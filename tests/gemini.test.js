import { test } from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { createHandler } from "../api/question.js";
import { proposals } from "../src/gemini.js";
import { createBrief } from "../src/briefs.js";
import { applyAnalysis, invalidateAnalysis } from "../src/analysis.js";
import { assess } from "../src/assessment.js";

test("analysis only returns sourced suggestions and preserves existing decisions", async () => {
  const brief = createBrief();
  brief.text = "Allow daily rentals with hourly late fees.";
  const item = {
    topic: "Late returns",
    quote: "hourly late fees",
    question: "How long is the grace period?",
    conflict: true,
  };
  const handler = createHandler("dummy", async (url, options) => {
    assert.equal(
      JSON.parse(options.body).generationConfig.responseMimeType,
      "application/json",
    );
    const text = JSON.stringify({
      requirements: [
        item,
        { ...item, quote: "invented" },
        { ...item, topic: "Budget" },
      ],
    });
    return Response.json({
      candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }],
    });
  });
  const res = await request(handler, "", {
    body: { mode: "analysis", context: brief.text },
  });
  assert.equal(res.data.requirements.length, 2);
  const rows = proposals(brief, res.data.requirements);
  assert.equal(rows.length, 1);
  brief.review.push(...rows);
  applyAnalysis(brief);
  assert.equal(
    brief.review.at(-1).suggestion.start,
    brief.text.indexOf(item.quote),
  );
  assert.equal(assess(brief).clashes.length, 1);
  assert.equal(proposals(brief, [item]).length, 0);
  invalidateAnalysis(brief);
  assert.equal(assess(brief).clashes.length, 0);
});

async function request(handler, context, overrides = {}) {
  const req = Object.assign(
    Readable.from([Buffer.from(JSON.stringify({ context }))]),
    { method: "POST", headers: { "content-type": "application/json" } },
    overrides,
  );
  const res = {
    writeHead(status) {
      this.status = status;
    },
    end(value) {
      this.data = JSON.parse(value);
    },
  };
  await handler(req, res);
  return res;
}
test("the question endpoint rejects invalid or unconfigured requests without calling Google", async () => {
  let calls = 0;
  const handler = createHandler("", () => calls++);
  assert.equal((await request(handler, "brief")).data.error, "missing_key");
  assert.equal((await request(handler, "x".repeat(2001))).status, 400);
  assert.equal(
    (await request(handler, "brief", { method: "GET" })).status,
    405,
  );
  assert.equal(
    (
      await request(handler, "brief", {
        headers: { "content-type": "text/plain" },
      })
    ).status,
    415,
  );
  assert.equal(
    (
      await request(handler, "brief", {
        headers: {
          "content-type": "application/json",
          "sec-fetch-site": "cross-site",
        },
      })
    ).status,
    403,
  );
  assert.equal(calls, 0);
});
test("Gemini gets a server-only key and only the finished question returns", async () => {
  const question = "How should the design change on a mobile screen?";
  const handler = createHandler("dummy-secret", async (url, options) => {
    assert.match(url, /gemini-3\.1-flash-lite:generateContent$/);
    assert.equal(options.headers["x-goog-api-key"], "dummy-secret");
    assert.equal(
      JSON.parse(options.body).contents[0].parts[0].text,
      "responsive website",
    );
    return Response.json({
      candidates: [
        {
          finishReason: "STOP",
          content: {
            parts: [{ thought: true, text: "internal" }, { text: question }],
          },
        },
      ],
    });
  });
  const response = await request(handler, "ignored", {
    body: { context: "responsive website" },
  });
  assert.equal(response.status, 200);
  assert.deepEqual(response.data, { question });
});
test("a stalled analysis or follow-up gets one retry, but quota errors do not", async () => {
  for (const analysis of [true, false]) {
    let calls = 0;
    const handler = createHandler("dummy", async () => {
      if (++calls === 1) {
        if (analysis) throw new DOMException("timeout", "TimeoutError");
        return new Response(null, { status: 504 });
      }
      const text = analysis
        ? JSON.stringify({ requirements: [] })
        : "Who approves the launch?";
      return Response.json({
        candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }],
      });
    });
    const body = {
      mode: analysis ? "analysis" : "question",
      context: "Build an app",
    };
    const result = await request(handler, "", { body });
    assert.equal(result.status, 200);
    assert.equal(calls, 2);
  }
  for (const [status, expectedCalls] of [
    [504, 2],
    [429, 1],
    [403, 1],
  ]) {
    let calls = 0;
    const handler = createHandler("dummy", async () => {
      calls++;
      return new Response(null, { status });
    });
    await request(handler, "Build an app");
    assert.equal(calls, expectedCalls);
  }
});
test("provider errors and invalid output stay private", async () => {
  for (const status of [403, 429, 200]) {
    const handler = createHandler("dummy", async () =>
      Response.json({ error: "private" }, { status }),
    );
    const response = await request(handler, "brief");
    assert.equal(response.status, status === 429 ? 429 : 502);
    assert.doesNotMatch(JSON.stringify(response.data), /private/);
  }
});

test("timeouts and DNS failures are distinguishable without exposing the original error", async () => {
  for (const [failure, status, error] of [
    [new DOMException("private", "TimeoutError"), 504, "timeout"],
    [new TypeError("private", { cause: { code: "ENOTFOUND" } }), 502, "dns"],
    [
      new TypeError("private", { cause: { code: "ECONNRESET" } }),
      502,
      "network",
    ],
  ]) {
    const handler = createHandler("fake", async () => {
      throw failure;
    });
    const result = await request(handler, "Review a bike rental app");
    assert.equal(result.status, status);
    assert.deepEqual(result.data, { error });
  }
});

test("Gemini key, access and quota failures return only safe error codes", async () => {
  for (const [status, reason, error] of [
    [400, "API_KEY_INVALID", "invalid_key"],
    [400, "OTHER", "bad_request"],
    [401, "", "invalid_key"],
    [403, "", "access_denied"],
    [404, "", "model_unavailable"],
    [429, "", "rate_limit"],
    [503, "", "overloaded"],
  ]) {
    const handler = createHandler("fake", async () =>
      Response.json(
        { error: { message: "private", details: [{ reason }] } },
        { status },
      ),
    );
    assert.deepEqual((await request(handler, "brief")).data, { error });
  }
});

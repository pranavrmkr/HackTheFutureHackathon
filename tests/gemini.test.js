import { test } from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { createHandler } from "../api/question.js";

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
    assert.match(url, /gemini-flash-latest:generateContent$/);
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

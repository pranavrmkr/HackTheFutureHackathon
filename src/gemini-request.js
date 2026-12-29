const errors = new Map(
  Object.entries({
    missing_key: "Gemini key missing on the server",
    invalid_key: "Google rejected the Gemini key. Check GEMINI_API_KEY",
    access_denied:
      "Gemini access denied. Check project access in Google AI Studio",
    model_unavailable: "Gemini model unavailable for this project",
    rate_limit: "Gemini request limit reached. Check your quota or try later",
    timeout: "Gemini timed out. Try again",
    dns: "The server could not resolve Google's API address. Check DNS",
    network: "The server could not connect to Gemini",
    bad_request: "Gemini rejected the request format",
    overloaded: "Gemini is busy. Try again later",
    blocked: "Gemini blocked the request or response",
    incomplete: "Gemini ran out of output tokens. Try a shorter brief",
    invalid_response: "Gemini returned an unreadable response",
    no_question: "Gemini returned no usable question",
  }),
);

export async function requestGemini(body, signal) {
  const timeout = AbortSignal.timeout(body.mode === "analysis" ? 65000 : 35000);
  try {
    const response = await fetch("/api/question", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.any([signal, timeout]),
    });
    const result = await response.json();
    if (response.ok) return result;
    return {
      error:
        errors.get(result?.error) ??
        (response.status === 429
          ? errors.get("rate_limit")
          : "Gemini unavailable"),
    };
  } catch (error) {
    if (timeout.aborted || error.name === "TimeoutError")
      return { error: errors.get("timeout") };
    return { error: "Gemini unavailable. Check the BriefReady server" };
  }
}

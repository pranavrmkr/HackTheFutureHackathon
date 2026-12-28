import { defineConfig, loadEnv } from "vite";
import { createHandler } from "./api/question.js";

export default defineConfig(({ mode }) => {
  function register(server) {
    // Read the local key on demand so a running preview picks up .env.local edits.
    let previousKey, handler;
    server.middlewares.use("/api/question", (req, res) => {
      const key = loadEnv(
        mode,
        process.cwd(),
        "GEMINI_API_KEY",
      ).GEMINI_API_KEY?.trim();
      if (!handler || previousKey !== key) {
        previousKey = key;
        handler = createHandler(key);
      }
      return handler(req, res);
    });
  }
  return {
    plugins: [
      {
        name: "briefready-questions",
        configureServer: register,
        configurePreviewServer: register,
      },
    ],
  };
});

import { defineConfig, loadEnv } from "vite";
import { createHandler } from "./api/question.js";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "GEMINI_API_KEY");
  const handler = createHandler(env.GEMINI_API_KEY?.trim());
  function register(server) {
    server.middlewares.use("/api/question", handler);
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

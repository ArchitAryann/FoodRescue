const path = require("path");
const dotenv = require("dotenv");

// Load backend/.env first if present, then root .env (never overriding existing env vars)
dotenv.config({ path: path.resolve(__dirname, "../.env") });
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const ROOT_DIR = path.resolve(__dirname, "../..");
const FRONTEND_DIR = path.join(ROOT_DIR, "frontend");

module.exports = {
  NODE_ENV: process.env.NODE_ENV || "development",
  PORT: Number(process.env.PORT) || 3000,
  HOST: process.env.HOST || "0.0.0.0",
  GEMINI_API_KEY: (process.env.GEMINI_API_KEY || "").trim(),
  GEMINI_MODEL: process.env.GEMINI_MODEL || "gemini-helium",
  GEMINI_TIMEOUT_MS: Number(process.env.GEMINI_TIMEOUT_MS) || 25000,
  JSON_BODY_LIMIT: process.env.JSON_BODY_LIMIT || "12mb",
  MAX_IMAGE_BYTES: 8 * 1024 * 1024, // 8 MB decoded image limit
  ROOT_DIR,
  FRONTEND_DIR,
};

const { GoogleGenAI } = require("@google/genai");
const { GEMINI_MODEL, GEMINI_TIMEOUT_MS } = require("../config/env");

const DEFAULT_MODEL = GEMINI_MODEL;
const DEFAULT_TIMEOUT_MS = GEMINI_TIMEOUT_MS;

let cachedClient = null;
let cachedApiKey = null;

/**
 * Returns a shared server-side GoogleGenAI client.
 * Reads GEMINI_API_KEY strictly from server environment variables.
 */
function getGeminiClient() {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    const err = new Error("GEMINI_API_KEY is not configured.");
    err.code = "API_KEY_MISSING";
    err.statusCode = 503;
    throw err;
  }

  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { "User-Agent": "aistudio-build" },
      },
    });
    cachedApiKey = apiKey;
  }

  return cachedClient;
}

/**
 * Runs a promise with an explicit timeout so hanging API calls fail cleanly.
 */
async function withTimeout(promise, timeoutMs = DEFAULT_TIMEOUT_MS) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          const err = new Error("AI request timed out.");
          err.code = "AI_TIMEOUT";
          err.statusCode = 504;
          reject(err);
        }, timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Calls Gemini via the Interactions API (stateless, store: false).
 */
async function createInteraction(params, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const ai = getGeminiClient();
  const payload = {
    model: params.model || DEFAULT_MODEL,
    store: false,
    ...params,
  };

  try {
    return await withTimeout(ai.interactions.create(payload), timeoutMs);
  } catch (err) {
    throw normalizeGeminiError(err);
  }
}

/**
 * Translates SDK/network errors into safe, user-facing error objects
 * without exposing API keys or internal stack traces.
 */
function normalizeGeminiError(err) {
  if (err && (err.code === "API_KEY_MISSING" || err.code === "AI_TIMEOUT")) {
    return err;
  }

  const rawStatus = Number(err?.status || err?.statusCode || err?.code);
  const rawMessage = String(err?.message || "");
  const lower = rawMessage.toLowerCase();

  const normalized = new Error("The AI service could not process your request right now.");
  normalized.code = "GEMINI_API_ERROR";
  normalized.statusCode = 502;

  if (rawStatus === 401 || rawStatus === 403 || lower.includes("permission_denied") || lower.includes("api_key_invalid") || lower.includes("api key")) {
    normalized.message = "The configured Gemini API key was rejected or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets.";
    normalized.code = "GEMINI_AUTH_ERROR";
    normalized.statusCode = 502;
  } else if (rawStatus === 429 || lower.includes("resource_exhausted") || lower.includes("quota") || lower.includes("rate limit")) {
    normalized.message = "AI request quota has been temporarily reached. Please wait a moment and try again, or enter details manually.";
    normalized.code = "GEMINI_RATE_LIMIT";
    normalized.statusCode = 429;
  } else if (rawStatus === 404 || lower.includes("not_found")) {
    normalized.message = "The configured Gemini model is unavailable. Please try again later or enter details manually.";
    normalized.code = "GEMINI_MODEL_NOT_FOUND";
    normalized.statusCode = 502;
  } else if (lower.includes("timeout") || lower.includes("timed out") || lower.includes("aborted")) {
    normalized.message = "The AI analysis timed out. Please try again with a smaller image or enter details manually.";
    normalized.code = "AI_TIMEOUT";
    normalized.statusCode = 504;
  } else if (lower.includes("fetch failed") || lower.includes("enotfound") || lower.includes("econnrefused")) {
    normalized.message = "Unable to reach the Gemini API service right now. Please try again or continue manually.";
    normalized.code = "GEMINI_NETWORK_ERROR";
    normalized.statusCode = 503;
  }

  return normalized;
}

module.exports = {
  DEFAULT_MODEL,
  DEFAULT_TIMEOUT_MS,
  getGeminiClient,
  createInteraction,
  normalizeGeminiError,
};

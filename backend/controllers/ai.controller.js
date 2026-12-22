const { createInteraction } = require("../services/gemini.service");
const { analyzeFoodImage } = require("../services/foodRecognition.service");

const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB decoded image limit
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

function normalizeMimeType(value) {
  const raw = String(value || "").trim().toLowerCase();
  if (raw === "image/jpg") return "image/jpeg";
  return raw;
}

/**
 * Inspects decoded binary header bytes to confirm the file actually matches
 * JPEG, PNG, or WEBP format rather than relying only on the client MIME type.
 */
function detectMimeFromMagicBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  // WEBP: "RIFF"...."WEBP"
  if (
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

function stripDataUrlPrefix(rawImage) {
  const value = String(rawImage || "").trim();
  const match = value.match(/^data:([^;]+);base64,(.+)$/i);
  if (match) {
    return { extractedMime: normalizeMimeType(match[1]), base64: match[2].replace(/\s+/g, "") };
  }
  return { extractedMime: "", base64: value.replace(/\s+/g, "") };
}

/**
 * POST /api/analyze-image (and /api/ai/analyze-food)
 */
async function analyzeImageController(req, res) {
  try {
    const body = req.body;
    if (!body || typeof body !== "object") {
      return res.status(400).json({
        error: "INVALID_REQUEST",
        message: "Please upload an image to analyse.",
        name: "",
        category: "Other",
      });
    }

    const rawImage = body.image;
    if (!rawImage || typeof rawImage !== "string") {
      return res.status(400).json({
        error: "NO_IMAGE",
        message: "No image was provided. Please select or capture a food photograph first.",
        name: "",
        category: "Other",
      });
    }

    const { extractedMime, base64 } = stripDataUrlPrefix(rawImage);
    const declaredMime = normalizeMimeType(body.mediaType || body.mimeType || extractedMime);

    if (!declaredMime || !ALLOWED_MIME_TYPES.has(declaredMime)) {
      return res.status(400).json({
        error: "UNSUPPORTED_FORMAT",
        message: "Unsupported file format. Please upload a JPEG, JPG, PNG, or WEBP image.",
        name: "",
        category: "Other",
      });
    }

    // Fast length pre-check before allocating decoded buffer
    const estimatedBytes = Math.floor((base64.length * 3) / 4);
    if (!base64 || estimatedBytes === 0) {
      return res.status(400).json({
        error: "EMPTY_IMAGE",
        message: "The uploaded image appears to be empty. Please choose another file.",
        name: "",
        category: "Other",
      });
    }

    if (estimatedBytes > MAX_IMAGE_BYTES + 1024) {
      return res.status(413).json({
        error: "IMAGE_TOO_LARGE",
        message: "Image exceeds the 8 MB size limit. Please upload a smaller photograph.",
        name: "",
        category: "Other",
      });
    }

    if (!/^[A-Za-z0-9+/=]+$/.test(base64)) {
      return res.status(400).json({
        error: "INVALID_IMAGE_DATA",
        message: "The uploaded image could not be read. Please try a different image file.",
        name: "",
        category: "Other",
      });
    }

    const imageBuffer = Buffer.from(base64, "base64");
    if (imageBuffer.length === 0) {
      return res.status(400).json({
        error: "EMPTY_IMAGE",
        message: "The uploaded image could not be decoded. Please select another file.",
        name: "",
        category: "Other",
      });
    }

    if (imageBuffer.length > MAX_IMAGE_BYTES) {
      return res.status(413).json({
        error: "IMAGE_TOO_LARGE",
        message: "Image exceeds the 8 MB size limit. Please upload a smaller photograph.",
        name: "",
        category: "Other",
      });
    }

    const detectedMime = detectMimeFromMagicBytes(imageBuffer);
    if (!detectedMime || !ALLOWED_MIME_TYPES.has(detectedMime)) {
      return res.status(400).json({
        error: "UNSUPPORTED_FORMAT",
        message: "The file content is not a valid JPEG, PNG, or WEBP image. Please upload a supported food photo.",
        name: "",
        category: "Other",
      });
    }

    const includeVisualScreening = body.includeVisualScreening !== false;

    const result = await analyzeFoodImage({
      imageBase64: imageBuffer.toString("base64"),
      mimeType: detectedMime,
      includeVisualScreening,
    });

    return res.status(200).json(result);
  } catch (err) {
    const statusCode = Number(err?.statusCode) || 500;
    const errorCode = err?.code || "ANALYSIS_FAILED";
    const userMessage =
      err?.code === "API_KEY_MISSING"
        ? "AI analysis is not configured yet. Please set GEMINI_API_KEY in Settings > Secrets, or enter the donation details manually."
        : err?.message || "Could not analyse the image right now. You can continue filling out the donation form manually.";

    console.error(`[FoodRecognition] ${errorCode} (${statusCode})`);

    return res.status(statusCode).json({
      error: errorCode,
      message: userMessage,
      name: "",
      category: "Other",
    });
  }
}

/**
 * POST /api/chat
 * Existing FoodRescue assistant chatbot route powered by the shared Gemini service.
 */
async function chatController(req, res) {
  try {
    const rawMessages = req.body?.messages;
    if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
      return res.status(400).json({
        reply: "Please enter a question so I can help.",
      });
    }

    // Keep recent bounded conversation turns and normalize safely
    const turns = rawMessages
      .slice(-16)
      .map((m) => {
        const text = String(m?.content || "").trim().slice(0, 1500);
        if (!text) return null;
        return {
          role: m?.role === "assistant" ? "assistant" : "user",
          text,
        };
      })
      .filter(Boolean);

    if (turns.length === 0) {
      return res.status(400).json({
        reply: "Please enter a question so I can help.",
      });
    }

    const input =
      turns.length === 1
        ? turns[0].text
        : turns.map((t) => ({
            type: t.role === "assistant" ? "model_output" : "user_input",
            content: [{ type: "text", text: t.text }],
          }));

    const interaction = await createInteraction({
      system_instruction:
        "You are the FoodRescue assistant. FoodRescue connects restaurants (who post surplus food), NGOs (who claim it) and volunteers (who pick it up and confirm collection). Answer questions about how the platform works, the AI Food Scanner, food safety basics for donation, and how to use each dashboard. Keep answers short and friendly. Never certify food safety from photos. If you don't know something, say so.",
      input,
    });

    const reply = (interaction.output_text || "").trim() || "Sorry, I couldn't generate a response right now.";
    return res.json({ reply });
  } catch (err) {
    const statusCode = Number(err?.statusCode) || 500;
    const reply =
      err?.code === "API_KEY_MISSING"
        ? "The FoodRescue assistant is unavailable until GEMINI_API_KEY is configured in Settings > Secrets."
        : "Sorry, I couldn't answer that right now.";
    console.error(`[Chat] ${err?.code || "CHAT_ERROR"} (${statusCode})`);
    return res.status(statusCode).json({ reply });
  }
}

module.exports = {
  MAX_IMAGE_BYTES,
  ALLOWED_MIME_TYPES,
  detectMimeFromMagicBytes,
  analyzeImageController,
  chatController,
};

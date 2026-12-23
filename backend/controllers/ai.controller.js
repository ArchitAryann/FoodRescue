const { createInteraction } = require("../services/gemini.service");
const { analyzeFoodImage } = require("../services/foodRecognition.service");
const {
  MAX_IMAGE_BYTES,
  ALLOWED_MIME_TYPES,
  detectMimeFromMagicBytes,
  validateImageUpload,
} = require("../validators/image.validator");

/**
 * POST /api/analyze-image (and /api/ai/analyze-food)
 */
async function analyzeImageController(req, res) {
  try {
    const validation = validateImageUpload(req.body);
    if (!validation.ok) {
      return res.status(validation.statusCode).json({
        error: validation.error,
        message: validation.message,
        name: "",
        category: "Other",
      });
    }

    const includeVisualScreening = req.body.includeVisualScreening !== false;

    const result = await analyzeFoodImage({
      imageBase64: validation.buffer.toString("base64"),
      mimeType: validation.mimeType,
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

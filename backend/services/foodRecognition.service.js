const { createInteraction } = require("./gemini.service");

const ALLOWED_CATEGORIES = [
  "Cooked meal",
  "Bakery",
  "Fruits & vegetables",
  "Dairy",
  "Snacks",
  "Beverages",
  "Packaged food",
  "Other",
];

const CATEGORY_ALIASES = {
  "cooked food": "Cooked meal",
  "cooked meal": "Cooked meal",
  "cooked meals": "Cooked meal",
  "meal": "Cooked meal",
  "meals": "Cooked meal",
  "prepared food": "Cooked meal",
  "prepared meal": "Cooked meal",
  "rice": "Cooked meal",
  "curry": "Cooked meal",
  "indian food": "Cooked meal",
  "bakery": "Bakery",
  "bakery product": "Bakery",
  "bakery products": "Bakery",
  "bread": "Bakery",
  "pastry": "Bakery",
  "fruits & vegetables": "Fruits & vegetables",
  "fruits and vegetables": "Fruits & vegetables",
  "fruit": "Fruits & vegetables",
  "fruits": "Fruits & vegetables",
  "vegetable": "Fruits & vegetables",
  "vegetables": "Fruits & vegetables",
  "produce": "Fruits & vegetables",
  "fresh produce": "Fruits & vegetables",
  "dairy": "Dairy",
  "milk": "Dairy",
  "cheese": "Dairy",
  "snacks": "Snacks",
  "snack": "Snacks",
  "beverages": "Beverages",
  "beverage": "Beverages",
  "drink": "Beverages",
  "drinks": "Beverages",
  "packaged food": "Packaged food",
  "packaged": "Packaged food",
  "canned": "Packaged food",
  "dry goods": "Packaged food",
  "other": "Other",
};

const FOOD_RECOGNITION_SCHEMA = {
  type: "object",
  properties: {
    is_food_recognizable: {
      type: "boolean",
      description: "True only if edible food items can be reasonably identified in the image.",
    },
    uncertainty_message: {
      type: "string",
      description: "Helpful explanation if the image is blurry, dark, non-food, or cannot be confidently identified. Empty string otherwise.",
    },
    suggested_name: {
      type: "string",
      description: "Concise combined dish or food listing title suitable for a donation form (e.g., 'Cooked Rice, Dal & Vegetable Curry'). Empty if unrecognizable.",
    },
    food_items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: {
            type: "string",
            description: "Specific visible food item name.",
          },
          category: {
            type: "string",
            description: `One of: ${ALLOWED_CATEGORIES.join(", ")}.`,
          },
          confidence: {
            type: "number",
            description: "Estimated model confidence between 0.0 and 1.0.",
          },
          description: {
            type: "string",
            description: "Short objective description of visible characteristics (color, texture, form, packaging).",
          },
        },
        required: ["name", "category", "confidence", "description"],
      },
    },
    overall_category: {
      type: "string",
      description: `Single best overall category from: ${ALLOWED_CATEGORIES.join(", ")}.`,
    },
    suggested_description: {
      type: "string",
      description: "1-2 sentence neutral description of the visible food and visual characteristics. Never include quantity, servings, expiry, storage, or safety certifications.",
    },
    visual_observations: {
      type: "array",
      items: {
        type: "string",
      },
      description: "Objective visual concerns requiring manual human inspection (e.g., possible mold-like growth, unusual discoloration, damaged packaging, visible foreign objects). Empty array if none are visible or screening is disabled.",
    },
    requires_manual_inspection: {
      type: "boolean",
      description: "True if any visual observation warrants closer manual inspection, or if the image is unclear.",
    },
  },
  required: [
    "is_food_recognizable",
    "uncertainty_message",
    "suggested_name",
    "food_items",
    "overall_category",
    "suggested_description",
    "visual_observations",
    "requires_manual_inspection",
  ],
};

function sanitizeText(value, maxLength = 300) {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function normalizeCategory(value) {
  const cleaned = sanitizeText(value, 60).toLowerCase();
  if (!cleaned) return "Other";
  if (CATEGORY_ALIASES[cleaned]) return CATEGORY_ALIASES[cleaned];

  const exact = ALLOWED_CATEGORIES.find((c) => c.toLowerCase() === cleaned);
  if (exact) return exact;

  if (cleaned.includes("fruit") || cleaned.includes("veg") || cleaned.includes("produce")) {
    return "Fruits & vegetables";
  }
  if (cleaned.includes("bak") || cleaned.includes("bread") || cleaned.includes("pastr")) {
    return "Bakery";
  }
  if (cleaned.includes("dairy") || cleaned.includes("milk") || cleaned.includes("yogurt") || cleaned.includes("paneer")) {
    return "Dairy";
  }
  if (cleaned.includes("packag") || cleaned.includes("sealed") || cleaned.includes("box") || cleaned.includes("can")) {
    return "Packaged food";
  }
  if (cleaned.includes("drink") || cleaned.includes("juice") || cleaned.includes("beverage")) {
    return "Beverages";
  }
  if (cleaned.includes("snack") || cleaned.includes("chip") || cleaned.includes("biscuit")) {
    return "Snacks";
  }
  if (cleaned.includes("cook") || cleaned.includes("meal") || cleaned.includes("rice") || cleaned.includes("curry") || cleaned.includes("dal") || cleaned.includes("soup")) {
    return "Cooked meal";
  }
  return "Other";
}

function normalizeConfidence(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0.5;
  // Handle models returning percentage values (e.g. 91) instead of 0-1 decimals
  const scaled = num > 5 && num <= 100 ? num / 100 : num;
  return Math.round(Math.min(1, Math.max(0, scaled)) * 100) / 100;
}

function buildPrompt(includeVisualScreening) {
  const screeningInstruction = includeVisualScreening
    ? `OPTIONAL VISUAL SCREENING (enabled):
- Carefully look for observable concerns that require manual human inspection:
  - Possible visible mold-like growth
  - Unusual discoloration, bruising, or wilting
  - Damaged, opened, bulging, or leaking packaging
  - Visible foreign objects or contamination indicators
- Record only objective visual observations in "visual_observations" (using cautious phrasing like "Possible..." or "Appears to show...").
- Set "requires_manual_inspection" to true if any observation is listed or if image clarity prevents reliable inspection.`
    : `OPTIONAL VISUAL SCREENING (disabled):
- Do NOT perform visual quality concern screening. Return an empty array [] for "visual_observations" and false for "requires_manual_inspection" unless the image is unrecognizable.`;

  return `You are a food image recognition assistant for the FoodRescue donation platform.
Analyze the provided photograph and return ONLY valid JSON matching the requested schema.

CRITICAL RULES:
1. Identify ALL distinct visible food items (single item or multiple items, including cooked Indian meals, thalis, rice, dal, curries, bakery items, produce, dairy, snacks, beverages, and packaged food).
2. Choose categories strictly from: ${ALLOWED_CATEGORIES.join(", ")}.
3. Confidence values must be realistic decimal model estimates between 0.0 and 1.0.
4. Keep descriptions neutral, visual, and easy for ordinary users to read. Mention helpful visual characteristics (e.g., color, texture, serving container, whole/cut, cooked/raw, sealed/open).
5. If the image is blurry, too dark, obstructed, contains no food, or cannot be confidently identified:
   - Set "is_food_recognizable" to false
   - Provide a clear, polite "uncertainty_message" asking the user to upload a clearer photo or enter details manually
   - Return empty "food_items": []
   - Do NOT guess or fabricate food items.
6. NEVER invent, guess, or mention quantity, number of servings, weight, preparation time, expiry/shelf life, storage temperature, allergens not directly visible, or pickup location.
7. NEVER claim that the food is safe to eat, fresh, edible, certified, or approved for donation. Visual analysis cannot detect bacteria, pathogens, or chemical contamination.

${screeningInstruction}`;
}

function validateAndSanitizeResponse(rawText, includeVisualScreening) {
  if (!rawText || typeof rawText !== "string") {
    const err = new Error("The AI returned an empty response. Please try again or enter details manually.");
    err.code = "INVALID_AI_RESPONSE";
    err.statusCode = 502;
    throw err;
  }

  // Strip optional markdown code fences if a model ever wraps JSON
  const cleanedJson = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  let parsed;
  try {
    parsed = JSON.parse(cleanedJson);
  } catch {
    const err = new Error("The AI returned an invalid response format. Please try again or enter details manually.");
    err.code = "INVALID_AI_RESPONSE";
    err.statusCode = 502;
    throw err;
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    const err = new Error("The AI returned an unexpected data structure. Please try again or enter details manually.");
    err.code = "INVALID_AI_RESPONSE";
    err.statusCode = 502;
    throw err;
  }

  const rawItems = Array.isArray(parsed.food_items) ? parsed.food_items : [];
  const foodItems = rawItems
    .slice(0, 20)
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const name = sanitizeText(item.name, 100);
      if (!name) return null;
      return {
        name,
        category: normalizeCategory(item.category),
        confidence: normalizeConfidence(item.confidence),
        description: sanitizeText(item.description, 220) || "Visible food item detected in the uploaded photograph.",
      };
    })
    .filter(Boolean);

  const isRecognizable = Boolean(parsed.is_food_recognizable) && foodItems.length > 0;
  const overallCategory = isRecognizable
    ? normalizeCategory(parsed.overall_category || foodItems[0]?.category)
    : "Other";

  let suggestedName = sanitizeText(parsed.suggested_name, 120);
  if (isRecognizable && !suggestedName) {
    suggestedName = foodItems
      .slice(0, 3)
      .map((i) => i.name)
      .join(", ");
    if (foodItems.length > 3) {
      suggestedName += ` & ${foodItems.length - 3} more`;
    }
  }

  const suggestedDescription = isRecognizable
    ? sanitizeText(parsed.suggested_description, 500) ||
      `Visible food items: ${foodItems.map((i) => i.name).join(", ")}.`
    : "";

  const uncertaintyMessage = !isRecognizable
    ? sanitizeText(parsed.uncertainty_message, 320) ||
      "We could not confidently identify the food in this photograph. Please upload a clearer, well-lit image or enter the donation details manually."
    : "";

  const rawObservations = includeVisualScreening && Array.isArray(parsed.visual_observations)
    ? parsed.visual_observations
    : [];

  const visualObservations = rawObservations
    .slice(0, 10)
    .map((obs) => sanitizeText(obs, 240))
    .filter(Boolean);

  const requiresManualInspection = includeVisualScreening
    ? Boolean(parsed.requires_manual_inspection) || visualObservations.length > 0 || !isRecognizable
    : !isRecognizable;

  // Backward-compatible top-level aliases (`name`, `category`) alongside full structured schema
  return {
    is_food_recognizable: isRecognizable,
    uncertainty_message: uncertaintyMessage,
    suggested_name: isRecognizable ? suggestedName : "",
    name: isRecognizable ? suggestedName : "",
    category: overallCategory,
    overall_category: overallCategory,
    suggested_description: suggestedDescription,
    food_items: isRecognizable ? foodItems : [],
    visual_observations: visualObservations,
    visual_screening_enabled: Boolean(includeVisualScreening),
    requires_manual_inspection: requiresManualInspection,
    disclaimer:
      "Visual recognition is an AI estimate only and cannot detect bacteria, pathogens, or chemical contamination. All food safety decisions must follow human inspection and proper food-handling procedures.",
    analyzed_at: new Date().toISOString(),
  };
}

/**
 * Sends a validated base64 food photograph to Gemini Vision via the Interactions API.
 */
async function analyzeFoodImage({ imageBase64, mimeType, includeVisualScreening = true }) {
  const interaction = await createInteraction({
    input: [
      {
        type: "image",
        mime_type: mimeType,
        data: imageBase64,
      },
      {
        type: "text",
        text: buildPrompt(Boolean(includeVisualScreening)),
      },
    ],
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: FOOD_RECOGNITION_SCHEMA,
    },
  });

  return validateAndSanitizeResponse(interaction.output_text, Boolean(includeVisualScreening));
}

module.exports = {
  ALLOWED_CATEGORIES,
  FOOD_RECOGNITION_SCHEMA,
  analyzeFoodImage,
  validateAndSanitizeResponse,
  normalizeCategory,
  sanitizeText,
};

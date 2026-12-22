const express = require("express");
const {
  analyzeImageController,
  chatController,
} = require("../controllers/ai.controller");

const router = express.Router();

// Existing endpoints (preserved for full backward compatibility)
router.post("/chat", chatController);
router.post("/analyze-image", analyzeImageController);

// Semantic alias for modular AI food recognition endpoint
router.post("/ai/analyze-food", analyzeImageController);

module.exports = router;

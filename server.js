require("dotenv").config();
const express = require("express");
const path = require("path");
const aiRoutes = require("./backend/routes/ai.routes");

const app = express();

// Limit JSON payloads to accommodate base64-encoded images up to 8 MB
app.use(express.json({ limit: "12mb" }));
app.use(express.static(path.join(__dirname, "Public"))); // only Public/ is exposed

// API routes
app.use("/api", aiRoutes);

// Handle oversized payload errors cleanly with JSON instead of HTML stack traces
app.use((err, req, res, next) => {
  if (err && err.type === "entity.too.large") {
    return res.status(413).json({
      error: "IMAGE_TOO_LARGE",
      message: "Image exceeds the 8 MB size limit. Please upload a smaller photograph.",
      name: "",
      category: "Other",
    });
  }
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({
      error: "INVALID_JSON",
      message: "Malformed request payload.",
    });
  }
  next(err);
});

const PORT = Number(process.env.PORT) || 3000;
app.listen(PORT, "0.0.0.0", () => console.log(`Running on http://0.0.0.0:${PORT}`));
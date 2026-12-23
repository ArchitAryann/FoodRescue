const express = require("express");
const path = require("path");
const { PORT, HOST, JSON_BODY_LIMIT, FRONTEND_DIR } = require("./config/env");
const aiRoutes = require("./routes/ai.routes");
const errorMiddleware = require("./middleware/error.middleware");

const app = express();

// Limit JSON payloads to accommodate base64-encoded images up to 8 MB
app.use(express.json({ limit: JSON_BODY_LIMIT }));

// API routes
app.use("/api", aiRoutes);

// Serve organized frontend layers without duplicating files
app.use("/styles", express.static(path.join(FRONTEND_DIR, "styles")));
app.use("/services", express.static(path.join(FRONTEND_DIR, "services")));
app.use("/assets", express.static(path.join(FRONTEND_DIR, "assets")));
app.use(express.static(path.join(FRONTEND_DIR, "public")));
app.use(express.static(path.join(FRONTEND_DIR, "pages")));

// Handle oversized or malformed JSON payloads cleanly
app.use(errorMiddleware);

app.listen(PORT, HOST, () => {
  console.log(`FoodRescue running on http://${HOST}:${PORT}`);
});
/**
 * Handles oversized JSON payloads and malformed JSON bodies cleanly
 * with structured JSON responses instead of HTML stack traces.
 */
function errorMiddleware(err, req, res, next) {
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

  return next(err);
}

module.exports = errorMiddleware;

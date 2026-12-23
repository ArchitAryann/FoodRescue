const { MAX_IMAGE_BYTES } = require("../config/env");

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
 * Validates an incoming image upload payload.
 * Returns `{ ok: true, buffer, mimeType }` or `{ ok: false, statusCode, error, message }`.
 */
function validateImageUpload(body) {
  if (!body || typeof body !== "object") {
    return {
      ok: false,
      statusCode: 400,
      error: "INVALID_REQUEST",
      message: "Please upload an image to analyse.",
    };
  }

  const rawImage = body.image;
  if (!rawImage || typeof rawImage !== "string") {
    return {
      ok: false,
      statusCode: 400,
      error: "NO_IMAGE",
      message: "No image was provided. Please select or capture a food photograph first.",
    };
  }

  const { extractedMime, base64 } = stripDataUrlPrefix(rawImage);
  const declaredMime = normalizeMimeType(body.mediaType || body.mimeType || extractedMime);

  if (!declaredMime || !ALLOWED_MIME_TYPES.has(declaredMime)) {
    return {
      ok: false,
      statusCode: 400,
      error: "UNSUPPORTED_FORMAT",
      message: "Unsupported file format. Please upload a JPEG, JPG, PNG, or WEBP image.",
    };
  }

  const estimatedBytes = Math.floor((base64.length * 3) / 4);
  if (!base64 || estimatedBytes === 0) {
    return {
      ok: false,
      statusCode: 400,
      error: "EMPTY_IMAGE",
      message: "The uploaded image appears to be empty. Please choose another file.",
    };
  }

  if (estimatedBytes > MAX_IMAGE_BYTES + 1024) {
    return {
      ok: false,
      statusCode: 413,
      error: "IMAGE_TOO_LARGE",
      message: "Image exceeds the 8 MB size limit. Please upload a smaller photograph.",
    };
  }

  if (!/^[A-Za-z0-9+/=]+$/.test(base64)) {
    return {
      ok: false,
      statusCode: 400,
      error: "INVALID_IMAGE_DATA",
      message: "The uploaded image could not be read. Please try a different image file.",
    };
  }

  const imageBuffer = Buffer.from(base64, "base64");
  if (imageBuffer.length === 0) {
    return {
      ok: false,
      statusCode: 400,
      error: "EMPTY_IMAGE",
      message: "The uploaded image could not be decoded. Please select another file.",
    };
  }

  if (imageBuffer.length > MAX_IMAGE_BYTES) {
    return {
      ok: false,
      statusCode: 413,
      error: "IMAGE_TOO_LARGE",
      message: "Image exceeds the 8 MB size limit. Please upload a smaller photograph.",
    };
  }

  const detectedMime = detectMimeFromMagicBytes(imageBuffer);
  if (!detectedMime || !ALLOWED_MIME_TYPES.has(detectedMime)) {
    return {
      ok: false,
      statusCode: 400,
      error: "UNSUPPORTED_FORMAT",
      message: "The file content is not a valid JPEG, PNG, or WEBP image. Please upload a supported food photo.",
    };
  }

  return {
    ok: true,
    buffer: imageBuffer,
    mimeType: detectedMime,
  };
}

module.exports = {
  MAX_IMAGE_BYTES,
  ALLOWED_MIME_TYPES,
  detectMimeFromMagicBytes,
  validateImageUpload,
};

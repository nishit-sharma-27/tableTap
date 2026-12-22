export function isValidHttpsImageUrl(value) {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 500) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

const CLOUDINARY_TRANSFORM_RE = /(?:^|,)(?:f|q|w|h|c|e|g|t|dpr|ar|b|r|bo)_[^/]+/;

/**
 * Returns a safe, optionally optimized HTTPS image URL.
 * - Rejects non-https://, javascript:, data:, http://, or malformed URLs (returns null).
 * - For Cloudinary URLs containing /upload/ without existing transforms, injects
 *   f_auto,q_auto,w_400,h_400,c_fill for compressed WebP delivery on 4G.
 * - Returns all other valid https:// URLs trimmed and unchanged.
 */
export function getOptimizedImageUrl(url) {
  if (!isValidHttpsImageUrl(url)) return null;
  const trimmed = url.trim();
  try {
    const parsed = new URL(trimmed);
    const isCloudinary =
      parsed.hostname === "res.cloudinary.com" ||
      parsed.hostname.endsWith(".cloudinary.com");
    const uploadMarker = "/upload/";
    if (isCloudinary && parsed.pathname.includes(uploadMarker)) {
      const idx = parsed.pathname.indexOf(uploadMarker);
      const afterUpload = parsed.pathname.slice(idx + uploadMarker.length);
      const firstSegment = afterUpload.split("/")[0] || "";
      const hasTransforms =
        !/^v\d+$/.test(firstSegment) && CLOUDINARY_TRANSFORM_RE.test(firstSegment);
      if (!hasTransforms) {
        parsed.pathname =
          `${parsed.pathname.slice(0, idx + uploadMarker.length)}f_auto,q_auto,w_400,h_400,c_fill/${afterUpload}`;
        return parsed.toString();
      }
    }
    return trimmed;
  } catch {
    return null;
  }
}

const MAX_BADGE_DIMENSION = 256;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Converts a user-selected image file into a compact data URL suitable for direct
 * storage in school.logo_url without requiring external object storage setup.
 */
export async function processBadgeImageFile(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select an image file (PNG, JPG, WebP, or SVG).");
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error("Badge image must be 5 MB or smaller.");
  }

  if (file.type === "image/svg+xml") {
    const svgText = await file.text();
    if (/<script[\s>]/i.test(svgText) || /on\w+\s*=/i.test(svgText)) {
      throw new Error("SVG files containing scripts or event handlers are not allowed.");
    }
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const scale = Math.min(1, MAX_BADGE_DIMENSION / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return await readAsDataUrl(file);
    }

    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    // Keep PNG for alpha transparency; JPEG/WebP compresses cleanly as PNG or WebP
    const pngUrl = canvas.toDataURL("image/png");
    if (pngUrl.length <= 160_000) return pngUrl;

    const webpUrl = canvas.toDataURL("image/webp", 0.86);
    return webpUrl.startsWith("data:image/webp") ? webpUrl : pngUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not read the selected image file."));
    img.src = src;
  });
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Failed to read the image file."));
    reader.readAsDataURL(file);
  });
}

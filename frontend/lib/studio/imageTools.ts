/**
 * Browser-side image helpers for Studio uploads: size checks, optional
 * downscaling of oversized photos, and canvas cropping.
 */

/** Longest edge we keep when optimizing. Plenty for full-width hero images. */
export const OPTIMIZE_MAX_EDGE = 2560;
/** Photos above this are flagged as oversized (slow pages, slow uploads). */
export const LARGE_IMAGE_BYTES = 5 * 1024 * 1024;
/** Narrower than this looks soft as a cover image on wide screens. */
export const LOW_RES_WIDTH = 1200;

export interface ImageInfo {
  width: number;
  height: number;
}

export function isRasterImage(file: File) {
  // GIFs may be animated; canvas would flatten them, so leave them alone.
  return /^image\/(jpeg|png|webp)$/.test(file.type);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function loadImage(src: string, crossOrigin = false): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not read that image."));
    img.src = src;
  });
}

export async function readImageInfo(file: File): Promise<ImageInfo | null> {
  if (!file.type.startsWith("image/")) return null;
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    return { width: img.naturalWidth, height: img.naturalHeight };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function canvasToFile(canvas: HTMLCanvasElement, name: string, type: string, quality = 0.86): Promise<File> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Could not process that image."));
          return;
        }
        const ext = type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg";
        resolve(new File([blob], name.replace(/\.[^.]+$/, "") + `.${ext}`, { type, lastModified: Date.now() }));
      },
      type,
      quality,
    );
  });
}

/** Output type: keep PNG/WebP (may have transparency), otherwise JPEG. */
function outputType(file: File) {
  return file.type === "image/png" || file.type === "image/webp" ? "image/webp" : "image/jpeg";
}

/**
 * Shrinks a photo so its longest edge is at most `maxEdge`. Returns the
 * original file when it's already small enough or isn't a plain raster image.
 */
export async function downscaleImage(file: File, info: ImageInfo | null, maxEdge = OPTIMIZE_MAX_EDGE): Promise<File> {
  if (!isRasterImage(file) || !info) return file;
  const longest = Math.max(info.width, info.height);
  if (longest <= maxEdge && file.size <= LARGE_IMAGE_BYTES) return file;
  const scale = Math.min(1, maxEdge / longest);
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(info.width * scale);
    canvas.height = Math.round(info.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const out = await canvasToFile(canvas, file.name, outputType(file));
    return out.size < file.size ? out : file;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export interface CropArea {
  /** Source-pixel rectangle. */
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Crops an image (blob: or remote URL) to `area`, capping the output's long
 * edge at OPTIMIZE_MAX_EDGE. Remote images need CORS; Cloudinary allows it.
 */
export async function cropImage(src: string, area: CropArea, name: string, type = "image/jpeg"): Promise<File> {
  let img: HTMLImageElement;
  try {
    img = await loadImage(src, !src.startsWith("blob:"));
  } catch {
    throw new Error("This image's host doesn't allow editing here. Download it, crop it, and upload it again.");
  }
  const scale = Math.min(1, OPTIMIZE_MAX_EDGE / Math.max(area.width, area.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(area.width * scale));
  canvas.height = Math.max(1, Math.round(area.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not crop that image.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height);
  try {
    return await canvasToFile(canvas, name, type);
  } catch {
    // A tainted canvas (no CORS) throws on export.
    throw new Error("This image's host doesn't allow editing here. Download it, crop it, and upload it again.");
  }
}

export async function loadForCrop(src: string): Promise<HTMLImageElement> {
  return loadImage(src, !src.startsWith("blob:"));
}

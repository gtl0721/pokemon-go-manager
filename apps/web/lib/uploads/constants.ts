export const UPLOAD_BUCKET = "pokemon-screenshots" as const;
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MIN_IMAGE_WIDTH = 320;
export const MIN_IMAGE_HEIGHT = 480;
export const MAX_IMAGE_WIDTH = 10_000;
export const MAX_IMAGE_HEIGHT = 10_000;
export const MAX_IMAGE_PIXELS = 40_000_000;

export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const ALLOWED_IMAGE_EXTENSIONS = [
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
] as const;

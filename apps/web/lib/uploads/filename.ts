import { ALLOWED_IMAGE_EXTENSIONS } from "./constants";

const CONTROL_OR_SEPARATOR_PATTERN = /[\u0000-\u001f\u007f/\\]/;
const SAFE_STEM_PATTERN = /[^A-Za-z0-9_-]+/g;

export function getFilenameExtension(filename: string): string {
  const dotIndex = filename.lastIndexOf(".");
  return dotIndex > 0 ? filename.slice(dotIndex).toLowerCase() : "";
}

export function hasAllowedImageExtension(filename: string): boolean {
  const extension = getFilenameExtension(filename);
  return ALLOWED_IMAGE_EXTENSIONS.some((allowed) => allowed === extension);
}

export function isSafeOriginalFilename(filename: string): boolean {
  const candidate = filename.trim();
  return (
    candidate.length > 0 &&
    candidate.length <= 255 &&
    !candidate.includes("..") &&
    !CONTROL_OR_SEPARATOR_PATTERN.test(candidate)
  );
}

export function sanitizeFilename(filename: string): string | null {
  if (!isSafeOriginalFilename(filename) || !hasAllowedImageExtension(filename)) {
    return null;
  }

  const extension = getFilenameExtension(filename);
  const stem = filename
    .slice(0, -extension.length)
    .normalize("NFKD")
    .replace(/[^\x00-\x7F]/g, "-")
    .replace(SAFE_STEM_PATTERN, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

  if (!stem) {
    return null;
  }

  return `${stem}${extension === ".jpeg" ? ".jpg" : extension}`;
}

export function isValidObjectPath(path: string, userId: string): boolean {
  const escapedUserId = userId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(
    `^${escapedUserId}/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/[A-Za-z0-9][A-Za-z0-9._-]{1,119}$`,
    "i",
  );
  return pattern.test(path) && !path.includes("..") && !path.includes("\\");
}

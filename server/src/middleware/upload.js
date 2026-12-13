import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import multer from "multer";
import { badRequest } from "../lib/errors.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const UPLOADS_ROOT = path.resolve(__dirname, "../../uploads");

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export const ALLOWED_IMAGE_EXTENSIONS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".gif",
]);

export function createUploadMiddleware(subfolder) {
  const targetDir = path.join(UPLOADS_ROOT, subfolder);
  fs.mkdirSync(targetDir, { recursive: true });

  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, targetDir),
    filename: (_req, file, cb) => {
      const safeOriginal = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
      const uniquePrefix = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
      cb(null, `${uniquePrefix}-${safeOriginal}`);
    },
  });

  return multer({
    storage,
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname || "").toLowerCase();
      if (
        !ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype) ||
        (ext && !ALLOWED_IMAGE_EXTENSIONS.has(ext))
      ) {
        return cb(
          badRequest(
            "Only JPEG, PNG, WEBP, and GIF image files are allowed",
            "INVALID_FILE_TYPE",
          ),
        );
      }
      return cb(null, true);
    },
  });
}

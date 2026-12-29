/**
 * Upload rules, shared by the browser (to fail fast and kindly) and the server
 * (which is the one that actually enforces them). The private storage bucket
 * enforces the same list and a 50 MB ceiling as a third line of defence.
 */

export type MediaKind = "image" | "video" | "audio";

export const MB = 1024 * 1024;

/** Per-kind limits. 50 MB is the Supabase free-plan limit for one file. */
export const MEDIA_LIMITS_BYTES: Record<MediaKind, number> = {
  image: 15 * MB,
  audio: 25 * MB,
  video: 50 * MB,
};

/** Accepted MIME types → the file extension we store them under. */
export const ALLOWED_MIME: Record<MediaKind, Record<string, string>> = {
  image: { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/heic": "heic" },
  audio: {
    "audio/webm": "webm", "audio/mp4": "m4a", "audio/mpeg": "mp3", "audio/ogg": "ogg",
    "audio/wav": "wav", "audio/x-m4a": "m4a", "audio/aac": "aac",
  },
  video: { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" },
};

/** "audio/webm;codecs=opus" → "audio/webm" */
export function normaliseMime(mime: string): string {
  return mime.split(";")[0].trim().toLowerCase();
}

export function classifyMime(mime: string): { kind: MediaKind; mime: string; ext: string } | null {
  const clean = normaliseMime(mime);
  for (const kind of Object.keys(ALLOWED_MIME) as MediaKind[]) {
    const ext = ALLOWED_MIME[kind][clean];
    if (ext) return { kind, mime: clean, ext };
  }
  return null;
}

export type UploadCheck =
  | { ok: true; kind: MediaKind; mime: string; ext: string }
  | { ok: false; error: string };

export function checkUpload(mime: string, size: number): UploadCheck {
  const found = classifyMime(mime);
  if (!found) return { ok: false, error: "That kind of file isn't supported. Try a photo, a short video or a voice note." };
  if (!Number.isFinite(size) || size <= 0) return { ok: false, error: "That file looks empty." };
  const limit = MEDIA_LIMITS_BYTES[found.kind];
  if (size > limit) {
    return { ok: false, error: `That ${found.kind} is too large (the limit is ${Math.round(limit / MB)} MB).` };
  }
  return { ok: true, ...found };
}

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
export const UUID_RE = new RegExp(`^${UUID}$`, "i");

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

/** Files live at <relationship id>/<owner id>/<file id>.<ext> — nothing else. */
export function buildStoragePath(relationshipId: string, ownerId: string, fileId: string, ext: string): string {
  return `${relationshipId}/${ownerId}/${fileId}.${ext}`;
}

export function isValidStoragePath(path: string, relationshipId: string, ownerId: string): boolean {
  const re = new RegExp(`^${relationshipId}/${ownerId}/${UUID}\\.[a-z0-9]{2,5}$`, "i");
  return isUuid(relationshipId) && isUuid(ownerId) && re.test(path);
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

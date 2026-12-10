import sharp from "sharp";

/**
 * 7lwany Store rule: never trust anything a customer sends.
 *
 * Every inbound picture is decoded and REDRAWN into a fresh file (pixels
 * only — no metadata, no trailing bytes, no original container), so what
 * reaches an agent's browser is an image we produced ourselves. Animated
 * WebP stickers keep their frames. Every other kind of attachment must
 * prove what it is by its leading bytes (magic number); anything that
 * doesn't match its declared type is refused.
 *
 * Returns null when the file is refused — callers must then show the
 * attachment as unavailable rather than serving the original bytes.
 */
export interface SanitizedMedia {
  buffer: Buffer;
  mimeType: string;
}

const MAX_IMAGE_PIXELS = 40_000_000; // ~ 6300×6300, far above any phone photo
const MAX_STICKER_PIXELS = 512 * 512 * 200; // 512² frames × 200 frames
const STICKER_TARGET_BYTES = 500 * 1024;

function startsWith(buf: Buffer, sig: number[], offset = 0): boolean {
  if (buf.length < offset + sig.length) return false;
  return sig.every((b, i) => buf[offset + i] === b);
}
const ascii = (s: string) => Array.from(s, (c) => c.charCodeAt(0));

function looksLikeAudio(buf: Buffer): boolean {
  return (
    startsWith(buf, ascii("OggS")) ||
    startsWith(buf, ascii("ID3")) ||
    (buf.length > 1 && buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) || // MPEG / ADTS AAC
    startsWith(buf, ascii("ftyp"), 4) || // m4a / mp4 audio
    startsWith(buf, ascii("#!AMR"))
  );
}

function looksLikeVideo(buf: Buffer): boolean {
  return startsWith(buf, ascii("ftyp"), 4);
}

const OFFICE_MIME = new Set([
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
]);

function looksLikeDocument(buf: Buffer, mime: string): boolean {
  if (mime === "application/pdf") return startsWith(buf, ascii("%PDF-"));
  if (OFFICE_MIME.has(mime)) return startsWith(buf, [0x50, 0x4b, 0x03, 0x04]);
  if (mime === "text/plain") {
    // Plain text only: valid UTF-8 and no NUL bytes.
    if (buf.includes(0)) return false;
    try {
      new TextDecoder("utf-8", { fatal: true }).decode(buf);
      return true;
    } catch {
      return false;
    }
  }
  return false; // every other document type is refused
}

async function redrawSticker(buf: Buffer): Promise<SanitizedMedia> {
  const encode = (quality: number) =>
    sharp(buf, { animated: true, limitInputPixels: MAX_STICKER_PIXELS, failOn: "error" })
      .webp({ quality, effort: 3 })
      .toBuffer();
  let out = await encode(80);
  if (out.length > STICKER_TARGET_BYTES) out = await encode(60);
  return { buffer: out, mimeType: "image/webp" };
}

async function redrawImage(buf: Buffer): Promise<SanitizedMedia> {
  const out = await sharp(buf, { limitInputPixels: MAX_IMAGE_PIXELS, failOn: "error" })
    .rotate() // bake in EXIF orientation; metadata is dropped on output
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer();
  return { buffer: out, mimeType: "image/jpeg" };
}

export async function sanitizeInboundMedia(
  input: Buffer | Uint8Array,
  declaredMime: string | null | undefined,
): Promise<SanitizedMedia | null> {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input);
  const mime = (declaredMime ?? "").split(";")[0].trim().toLowerCase();
  const top = mime.split("/")[0];
  try {
    if (top === "image") {
      // WebP is what WhatsApp stickers are; keep it (and its animation).
      return mime === "image/webp" ? await redrawSticker(buf) : await redrawImage(buf);
    }
    if (top === "audio") return looksLikeAudio(buf) ? { buffer: buf, mimeType: mime } : null;
    if (top === "video") return looksLikeVideo(buf) ? { buffer: buf, mimeType: mime } : null;
    if (top === "application" || top === "text") {
      return looksLikeDocument(buf, mime) ? { buffer: buf, mimeType: mime } : null;
    }
    return null;
  } catch (error) {
    console.warn(
      "[sanitize-inbound] refused:",
      mime,
      error instanceof Error ? error.message : error,
    );
    return null;
  }
}

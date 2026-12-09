import type { R2Bucket } from "@cloudflare/workers-types";
import { detectPaymentProofFileType } from "./payment-proof-upload.service";

export const LEXAI_MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const LEXAI_MAX_BASE64_LENGTH = 4 * Math.ceil(LEXAI_MAX_IMAGE_BYTES / 3);
export class LexaiImageError extends Error {}
const allowed = new Set(["image/jpeg", "image/png", "image/webp"]);
export function validateLexaiImage(bytes: Uint8Array) {
  if (!bytes.length || bytes.length > LEXAI_MAX_IMAGE_BYTES)
    throw new LexaiImageError("image_size");
  const type = detectPaymentProofFileType(bytes);
  if (!type || !allowed.has(type.contentType))
    throw new LexaiImageError("image_type");
  return type;
}
export function decodeLexaiUpload(base64: string) {
  if (
    !base64.length ||
    base64.length > LEXAI_MAX_BASE64_LENGTH ||
    base64.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(base64)
  )
    throw new LexaiImageError("image_encoding");
  const bytes = Buffer.from(base64, "base64");
  if (bytes.toString("base64") !== base64)
    throw new LexaiImageError("image_encoding");
  return { bytes, ...validateLexaiImage(bytes) };
}
export function lexaiImageKey(url: string, userId: number, publicBase: string) {
  let key: string;
  try {
    const source = new URL(url),
      base = new URL(publicBase.endsWith("/") ? publicBase : publicBase + "/");
    if (
      source.origin !== base.origin ||
      source.search ||
      source.hash ||
      source.username ||
      source.password ||
      !source.pathname.startsWith(base.pathname)
    )
      throw Error();
    key = decodeURIComponent(source.pathname.slice(base.pathname.length));
  } catch {
    throw new LexaiImageError("image_owner");
  }
  const prefix = `lexai/${userId}/`;
  if (
    !Number.isSafeInteger(userId) ||
    userId <= 0 ||
    !key.startsWith(prefix) ||
    !key.slice(prefix.length) ||
    key.slice(prefix.length).includes("/") ||
    key.includes("\\") ||
    key.includes("\0")
  )
    throw new LexaiImageError("image_owner");
  return key;
}
async function bounded<T>(job: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      job,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new LexaiImageError("image_timeout")),
          ms
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
export async function loadLexaiImage(
  bucket: Pick<R2Bucket, "get">,
  url: string,
  userId: number,
  publicBase: string
) {
  const key = lexaiImageKey(url, userId, publicBase);
  const object = await bounded(bucket.get(key), 8000);
  if (!object || object.size <= 0 || object.size > LEXAI_MAX_IMAGE_BYTES)
    throw new LexaiImageError("image_missing");
  const bytes = new Uint8Array(await bounded(object.arrayBuffer(), 8000));
  if (bytes.byteLength !== object.size)
    throw new LexaiImageError("image_incomplete");
  const type = validateLexaiImage(bytes);
  // Read owned storage once. Provider URL downloads cannot fail or reveal the
  // original public object URL; memory is bounded by the existing5MiB UI cap.
  return `data:${type.contentType};base64,${Buffer.from(bytes).toString("base64")}`;
}

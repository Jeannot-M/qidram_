import "server-only";

export const MAX_VOICE_BYTES = 12 * 1024 * 1024;

/** Reconnaît le format d'un vocal à ses premiers octets (on ne croit pas le nom du fichier). */
export function audioKind(buf: Buffer): "webm" | "mp4" | "ogg" | null {
  if (buf.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) return "webm";
  if (buf.subarray(4, 8).toString() === "ftyp") return "mp4";
  if (buf.subarray(0, 4).toString() === "OggS") return "ogg";
  return null;
}

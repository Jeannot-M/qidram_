import { isAdmin } from "@/lib/admin-auth";
import { getOrder, readVoice } from "@/lib/store";

const TYPES: Record<string, string> = { webm: "audio/webm", mp4: "audio/mp4", ogg: "audio/ogg" };

/** Vocal d'un client. Gère "Range", que Safari exige pour lire un son. */
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return new Response("Non autorisé", { status: 401 });
  const order = await getOrder((await ctx.params).id);
  const buf = order?.voice && (await readVoice(order.id, order.voice.file));
  if (!order?.voice || !buf) return new Response("Introuvable", { status: 404 });

  const ext = order.voice.file.split(".")[1];
  const headers: Record<string, string> = {
    "Content-Type": TYPES[ext] ?? "application/octet-stream",
    "Content-Disposition": `inline; filename="${order.number}.${ext}"`,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
  };
  const m = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (!m) return new Response(new Uint8Array(buf), { headers });

  const start = Number(m[1]);
  const end = Math.min(m[2] ? Number(m[2]) : buf.length - 1, buf.length - 1);
  if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${buf.length}` } });
  return new Response(new Uint8Array(buf.subarray(start, end + 1)), {
    status: 206,
    headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${buf.length}` },
  });
}

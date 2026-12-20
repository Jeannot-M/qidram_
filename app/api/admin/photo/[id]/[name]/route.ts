import { isAdmin } from "@/lib/admin-auth";
import { readPhoto } from "@/lib/store";

const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

export async function GET(_req: Request, ctx: { params: Promise<{ id: string; name: string }> }) {
  if (!(await isAdmin())) return new Response("Non autorisé", { status: 401 });
  const { id, name } = await ctx.params;
  const buf = await readPhoto(id, name);
  if (!buf) return new Response("Introuvable", { status: 404 });
  return new Response(new Uint8Array(buf), {
    headers: { "Content-Type": TYPES[name.split(".")[1]] ?? "application/octet-stream", "Cache-Control": "private, no-store" },
  });
}

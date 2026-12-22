import { NextResponse } from "next/server";
import { getOrder, readPhoto } from "@/lib/store";

/** Les illustrations au fur et à mesure (suivi et studio). La photo de l'enfant n'est jamais servie ici. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string; name: string }> }) {
  const { id, name } = await ctx.params;
  if (!/^(hero|cover|p\d{2})\.jpg$/.test(name)) return new NextResponse(null, { status: 404 });
  const order = await getOrder(id);
  if (!order || order.kind !== "book") return new NextResponse(null, { status: 404 });
  const data = await readPhoto(order.id, name);
  if (!data) return new NextResponse(null, { status: 404 });
  return new NextResponse(new Uint8Array(data), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=86400" },
  });
}

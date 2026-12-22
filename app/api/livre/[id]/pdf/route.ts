import { NextResponse } from "next/server";
import { bookDownload, getOrder } from "@/lib/store";

/** Téléchargement du livre terminé. Le lien secret de la commande fait office de clé. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const order = await getOrder(id);
  if (!order || order.kind !== "book" || !order.job?.pdf || order.job.stage !== "done") {
    return NextResponse.json({ error: "Livre introuvable." }, { status: 404 });
  }
  const file = await bookDownload(order.id, order.job.pdf);
  if (!file) return NextResponse.json({ error: "Livre introuvable." }, { status: 404 });
  if ("url" in file) return NextResponse.redirect(file.url, 302);
  const name = `${order.book?.child ?? "livre"}-qidram.pdf`.replace(/[^\p{L}\p{N}.-]+/gu, "-");
  return new NextResponse(new Uint8Array(file.data), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

import { after, NextResponse } from "next/server";
import { PICTURE_KEYS, kick } from "@/lib/book/engine";
import { orderLength } from "@/lib/config";
import { siteOrigin } from "@/lib/origin";
import { refreshPayment } from "@/lib/payment";
import { listOrders, queuePosition } from "@/lib/store";
import type { Order } from "@/lib/types";

/** Où en est le livre, pour la page de suivi (sans rien de privé). */
function bookProgress(o: Order) {
  const j = o.job;
  if (!j) return null;
  const ready = PICTURE_KEYS.filter((k) => j.pictures[k]?.file);
  return {
    stage: j.stage,
    title: j.story?.title ?? null,
    pictures: ready,
    total: PICTURE_KEYS.length,
    demo: j.demo,
    pdf: j.stage === "done" ? `/api/livre/${o.id}/pdf` : null,
  };
}

/** Interroge l'état d'une commande (le lien secret `id` fait office de clé). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const order = await refreshPayment(id);
  if (!order) return NextResponse.json({ error: "Commande introuvable." }, { status: 404 });
  const all = await listOrders();

  // Livre en cours qui n'a pas bougé depuis une minute : on relance le moteur.
  const j = order.job;
  if (order.kind === "book" && j && !["done", "failed", "blocked"].includes(j.stage) && Date.now() - Date.parse(j.updatedAt) > 60_000) {
    const origin = await siteOrigin();
    after(() => kick(origin));
  }

  return NextResponse.json({
    id: order.id,
    number: order.number,
    kind: order.kind ?? "video",
    status: order.status,
    queue: order.kind === "book" ? null : (queuePosition(all, order) ?? null),
    names: order.names,
    length: orderLength(order),
    price: order.price,
    payPhone: order.payPhone,
    videoUrl: order.status === "delivered" ? (order.videoUrl ?? null) : null,
    book: order.kind === "book" ? bookProgress(order) : null,
    mock: Boolean(order.payment.mock),
    failReason: order.status === "failed" ? (order.payment.failReason ?? "declined") : null,
  });
}

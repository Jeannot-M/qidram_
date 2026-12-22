import { NextResponse } from "next/server";
import { orderLength } from "@/lib/config";
import { refreshPayment } from "@/lib/payment";
import { listOrders, queuePosition } from "@/lib/store";

/** Interroge l'état d'une commande (le lien secret `id` fait office de clé). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const order = await refreshPayment(id);
  if (!order) return NextResponse.json({ error: "Commande introuvable." }, { status: 404 });
  const all = await listOrders();
  return NextResponse.json({
    id: order.id,
    number: order.number,
    status: order.status,
    queue: queuePosition(all, order) ?? null,
    names: order.names,
    length: orderLength(order),
    price: order.price,
    payPhone: order.payPhone,
    videoUrl: order.status === "delivered" ? (order.videoUrl ?? null) : null,
    mock: Boolean(order.payment.mock),
    failReason: order.status === "failed" ? (order.payment.failReason ?? "declined") : null,
  });
}

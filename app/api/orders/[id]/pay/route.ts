import { NextResponse } from "next/server";
import { normalizePhone, requestPayment } from "@/lib/flexpay";
import { getOrder, updateOrder } from "@/lib/store";

/** Relance la demande de paiement (numéro corrigé, délai dépassé, solde insuffisant...). */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const order = await getOrder(id);
  if (!order) return NextResponse.json({ error: "Commande introuvable." }, { status: 404 });
  if (order.status === "paid" || order.status === "in_production" || order.status === "delivered") {
    return NextResponse.json({ error: "Cette commande est déjà payée." }, { status: 409 });
  }
  if (order.payment.attempts >= 6) {
    return NextResponse.json({ error: "Trop d'essais. Contactez-nous avec votre numéro de commande." }, { status: 429 });
  }

  const body = (await request.json().catch(() => ({}))) as { phone?: string };
  const phone = body.phone ? normalizePhone(body.phone) : order.payPhone;
  if (!phone) return NextResponse.json({ error: "Numéro invalide. Exemple : 0812345678." }, { status: 400 });

  const attempt = order.payment.attempts + 1;
  const reference = `${order.id}-${attempt}`;
  const init = await requestPayment({ phone, amount: order.price, reference });
  await updateOrder(id, (o) => {
    o.payPhone = phone;
    o.status = "awaiting_payment";
    o.createdAt = init.ok && init.mock ? new Date().toISOString() : o.createdAt;
    o.payment.attempts = attempt;
    o.payment.reference = reference;
    o.payment.failReason = undefined;
    if (init.ok) {
      o.payment.orderNumber = init.orderNumber;
      o.payment.mock = init.mock;
    }
  });
  if (!init.ok) return NextResponse.json({ error: init.message }, { status: 502 });
  return NextResponse.json({ ok: true, mock: init.mock });
}

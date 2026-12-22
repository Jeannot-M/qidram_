import "server-only";
import { after } from "next/server";
import { kick, newJob } from "./book/engine";
import { newWeddingJob } from "./wedding/engine";
import { checkPayment } from "./flexpay";
import { siteOrigin } from "./origin";
import { getOrder, updateOrder } from "./store";
import type { Order } from "./types";

/** Vérifie le paiement d'une commande en attente et la passe en "payée" si FlexPay confirme. */
export async function refreshPayment(id: string): Promise<Order | undefined> {
  const order = await getOrder(id);
  if (!order || order.status !== "awaiting_payment" || !order.payment.orderNumber) return order;
  // Garde-fou : une commande sans vrai prix ne peut jamais passer en "payée".
  if (!(order.price >= 1)) return order;
  const result = await checkPayment(
    { orderNumber: order.payment.orderNumber, reference: order.payment.reference },
    { amount: order.price, currency: "USD", startedAt: order.createdAt },
  );
  if (result.state === "pending") return order;
  let nowPaid = false;
  const updated = await updateOrder(id, (o) => {
    if (o.status !== "awaiting_payment") return;
    if (result.state === "paid") {
      o.status = "paid";
      o.paidAt = new Date().toISOString();
      o.payment.providerReference = result.providerReference;
      // Livre : le moteur prend le relais tout seul.
      if (o.kind === "book" && !o.job) o.job = newJob();
      // Vidéo : le studio mariage prépare le scénario et les fiches tout seul.
      if (o.kind !== "book" && !o.wedding) o.wedding = newWeddingJob();
      nowPaid = true;
    } else {
      o.status = "failed";
      o.payment.failReason = result.reason;
    }
  });
  if (nowPaid) {
    const origin = await siteOrigin();
    after(() => kick(origin));
  }
  return updated;
}

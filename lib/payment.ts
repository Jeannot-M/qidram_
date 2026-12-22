import "server-only";
import { checkPayment } from "./flexpay";
import { getOrder, updateOrder } from "./store";
import type { Order } from "./types";

/** Vérifie le paiement d'une commande en attente et la passe en "payée" si FlexPay confirme. */
export async function refreshPayment(id: string): Promise<Order | undefined> {
  const order = await getOrder(id);
  if (!order || order.status !== "awaiting_payment" || !order.payment.orderNumber) return order;
  const result = await checkPayment(
    { orderNumber: order.payment.orderNumber, reference: order.payment.reference },
    { amount: order.price, currency: "USD", startedAt: order.createdAt },
  );
  if (result.state === "pending") return order;
  return updateOrder(id, (o) => {
    if (o.status !== "awaiting_payment") return;
    if (result.state === "paid") {
      o.status = "paid";
      o.paidAt = new Date().toISOString();
      o.payment.providerReference = result.providerReference;
    } else {
      o.status = "failed";
      o.payment.failReason = result.reason;
    }
  });
}

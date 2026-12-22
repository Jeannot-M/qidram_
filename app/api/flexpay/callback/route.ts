import { NextResponse } from "next/server";
import { refreshPayment } from "@/lib/payment";
import { getOrder, listOrders } from "@/lib/store";

/**
 * FlexPay appelle cette adresse après le paiement (même si le client a fermé la page).
 * Le contenu reçu n'est jamais cru tel quel : on retrouve la commande, puis on redemande
 * l'état réel à FlexPay (refreshPayment), qui contrôle la transaction, le montant et la devise.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  let body: { reference?: string; orderNumber?: string } = {};
  try {
    body = JSON.parse(raw);
  } catch {
    body = Object.fromEntries(new URLSearchParams(raw));
  }

  const reference = String(body.reference ?? "");
  const orderNumber = String(body.orderNumber ?? "");

  // Notre référence est « <id commande>-<essai> »
  let id = reference.includes("-") ? reference.slice(0, reference.lastIndexOf("-")) : "";
  if (!id || !(await getOrder(id))) {
    // Sinon, on cherche la commande par le numéro de transaction FlexPay
    const match = orderNumber ? (await listOrders()).find((o) => o.payment.orderNumber === orderNumber) : undefined;
    id = match?.id ?? "";
  }

  if (id) await refreshPayment(id);
  return NextResponse.json({ ok: true });
}

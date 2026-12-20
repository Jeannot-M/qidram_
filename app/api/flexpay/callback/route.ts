import { NextResponse } from "next/server";
import { refreshPayment } from "@/lib/payment";

/**
 * FlexPay appelle cette adresse après le paiement.
 * Le contenu reçu n'est jamais cru tel quel : on retrouve la commande par sa référence
 * puis on redemande l'état réel à FlexPay (refreshPayment).
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { reference?: string };
  const id = String(body.reference ?? "").split("-")[0];
  if (id) await refreshPayment(id);
  return NextResponse.json({ ok: true });
}

import { NextResponse } from "next/server";
import { normalizePhone } from "@/lib/flexpay";
import { findByNumber } from "@/lib/store";

/** Retrouve une commande à partir de son code (ex. MS-0001) et du numéro mobile money. */
export async function POST(request: Request) {
  let body: { code?: string; phone?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  const code = String(body.code ?? "").trim().toUpperCase();
  const phone = normalizePhone(String(body.phone ?? ""));

  if (!code || !phone) {
    return NextResponse.json({ error: "Entrez votre code de commande et votre numéro." }, { status: 400 });
  }

  const order = await findByNumber(code);
  if (!order || order.payPhone !== phone) {
    return NextResponse.json({ error: "Aucune commande trouvée avec ce code et ce numéro." }, { status: 404 });
  }

  return NextResponse.json({ id: order.id, number: order.number });
}

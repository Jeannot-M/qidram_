import "server-only";

/**
 * Intégration FlexPay (paiement mobile money RDC).
 *
 * ATTENTION : la documentation officielle de FlexPay est privée. Les champs ci-dessous
 * suivent les bibliothèques communautaires publiques et DOIVENT être vérifiés avec la
 * documentation que FlexPay te remet avec ton compte marchand. Tout ce qui dépend de
 * leur format est isolé dans ce fichier (3 fonctions) pour qu'un ajustement reste local.
 *
 * Variables d'environnement (voir .env.example) :
 *   FLEXPAY_TOKEN       jeton d'API (Bearer)
 *   FLEXPAY_MERCHANT    code marchand
 *   FLEXPAY_BASE_URL    par défaut https://backend.flexpay.cd/api/rest/v1
 *   SITE_URL            adresse publique du site (pour l'adresse de rappel/callback)
 *
 * Sans FLEXPAY_TOKEN, le site fonctionne en MODE DÉMONSTRATION : aucun argent n'est
 * demandé et le paiement est confirmé automatiquement après quelques secondes.
 */

const BASE = process.env.FLEXPAY_BASE_URL || "https://backend.flexpay.cd/api/rest/v1";
const TOKEN = process.env.FLEXPAY_TOKEN;
const MERCHANT = process.env.FLEXPAY_MERCHANT;

export const isMock = !TOKEN || !MERCHANT;

/**
 * Le mode démo ne doit jamais tourner en production : sans identifiants FlexPay,
 * aucun paiement n'est simulé et aucune commande n'est confirmée.
 * En développement (`npm run dev`), la démo reste disponible.
 */
export const demoAllowed = !isMock || process.env.NODE_ENV !== "production";

/** 0812345678, +243 81 234 5678, 243812345678 -> 243812345678 (12 chiffres) */
export function normalizePhone(input: string): string | null {
  let d = input.replace(/[^\d]/g, "");
  if (d.startsWith("00243")) d = d.slice(2);
  if (d.length === 10 && d.startsWith("0")) d = `243${d.slice(1)}`;
  if (d.length === 9) d = `243${d}`;
  return /^243\d{9}$/.test(d) ? d : null;
}

export type InitResult = { ok: true; orderNumber: string; mock: boolean } | { ok: false; message: string };

export async function requestPayment(args: {
  phone: string;
  amount: number;
  reference: string;
}): Promise<InitResult> {
  if (isMock) {
    if (!demoAllowed) return { ok: false, message: "Le paiement n'est pas disponible pour le moment. Réessayez plus tard." };
    return { ok: true, orderNumber: `DEMO-${args.reference}`, mock: true };
  }
  const site = (process.env.SITE_URL || "").replace(/\/$/, "");
  try {
    const res = await fetch(`${BASE}/paymentService`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${TOKEN}` },
      body: JSON.stringify({
        merchant: MERCHANT,
        type: "1", // 1 = mobile money
        phone: args.phone,
        reference: args.reference,
        amount: String(args.amount),
        currency: "USD",
        callbackUrl: `${site}/api/flexpay/callback`,
      }),
      signal: AbortSignal.timeout(20000),
    });
    const json = (await res.json().catch(() => ({}))) as { code?: string; message?: string; orderNumber?: string };
    if (json.code === "0" && json.orderNumber) {
      return { ok: true, orderNumber: json.orderNumber, mock: false };
    }
    return { ok: false, message: json.message || "Le paiement n'a pas pu démarrer." };
  } catch {
    return { ok: false, message: "FlexPay ne répond pas. Réessayez dans un instant." };
  }
}

export type CheckResult = { state: "paid" | "failed" | "pending"; providerReference?: string };

/** Vérifie auprès de FlexPay (on ne fait jamais confiance au seul contenu du callback). */
export async function checkPayment(orderNumber: string, startedAt: string): Promise<CheckResult> {
  if (isMock || orderNumber.startsWith("DEMO-")) {
    if (!demoAllowed) return { state: "pending" };
    return Date.now() - new Date(startedAt).getTime() > 6000 ? { state: "paid" } : { state: "pending" };
  }
  try {
    const res = await fetch(`${BASE}/check/${encodeURIComponent(orderNumber)}`, {
      headers: { Authorization: `Bearer ${TOKEN}` },
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
    const json = (await res.json().catch(() => ({}))) as {
      code?: string;
      transaction?: { status?: string; reference?: string };
    };
    const status = json.transaction?.status;
    if (status === "0") return { state: "paid", providerReference: json.transaction?.reference };
    if (status === "1") return { state: "failed" };
    return { state: "pending" };
  } catch {
    return { state: "pending" };
  }
}

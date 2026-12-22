import "server-only";

/**
 * Intégration FlexPay (paiement mobile money RDC), selon la documentation
 * « FlexPay API corporate v2.0 » remise avec le compte marchand.
 *
 * Variables d'environnement (voir .env.example) :
 *   FLEXPAY_TOKEN       jeton d'API (Bearer), sans le mot « Bearer »
 *   FLEXPAY_MERCHANT    code marchand
 *   FLEXPAY_PAY_URL     par défaut https://corporateapi.flexpay.cd/api/rest/v1
 *   FLEXPAY_CHECK_URL   par défaut https://apicheck.flexpaie.com/api/rest/v1
 *   SITE_URL            adresse publique du site (pour l'adresse de rappel/callback)
 *
 * Sans FLEXPAY_TOKEN, le site fonctionne en MODE DÉMONSTRATION (en développement seulement) :
 * aucun argent n'est demandé et le paiement est confirmé automatiquement après quelques secondes.
 */

// L'ancienne adresse backend.flexpay.cd n'existe plus : FlexPay a déplacé son API.
const PAY_URL = (process.env.FLEXPAY_PAY_URL || "https://corporateapi.flexpay.cd/api/rest/v1").replace(/\/$/, "");
const CHECK_URL = (process.env.FLEXPAY_CHECK_URL || "https://apicheck.flexpaie.com/api/rest/v1").replace(/\/$/, "");
const TOKEN = (process.env.FLEXPAY_TOKEN || "").replace(/^Bearer\s+/i, "").trim();
const MERCHANT = (process.env.FLEXPAY_MERCHANT || "").trim();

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

/** 15 -> "15", 15.5 -> "15.5" (FlexPay refuse les montants mal formés). */
const formatAmount = (n: number) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100));

export type InitResult = { ok: true; orderNumber: string; mock: boolean } | { ok: false; message: string };

export async function requestPayment(args: {
  phone: string;
  amount: number;
  reference: string;
  currency?: "USD" | "CDF";
}): Promise<InitResult> {
  if (isMock) {
    if (!demoAllowed) return { ok: false, message: "Le paiement n'est pas disponible pour le moment. Réessayez plus tard." };
    return { ok: true, orderNumber: `DEMO-${args.reference}`, mock: true };
  }
  const site = (process.env.SITE_URL || "").replace(/\/$/, "");
  try {
    const res = await fetch(`${PAY_URL}/paymentService`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${TOKEN}` },
      body: JSON.stringify({
        merchant: MERCHANT,
        type: "1", // 1 = mobile money
        phone: args.phone,
        reference: args.reference,
        amount: formatAmount(args.amount),
        currency: args.currency ?? "USD",
        callback_url: `${site}/api/flexpay/callback`,
      }),
      signal: AbortSignal.timeout(30000),
    });
    const json = (await res.json().catch(() => ({}))) as { code?: string | number; message?: string; orderNumber?: string };
    if (String(json.code) === "0" && json.orderNumber) {
      return { ok: true, orderNumber: json.orderNumber, mock: false };
    }
    console.error("FlexPay: demande refusée", { reference: args.reference, code: json.code, message: json.message });
    return { ok: false, message: "La demande de paiement n'a pas pu être envoyée. Vérifiez le numéro et réessayez." };
  } catch (e) {
    console.error("FlexPay: pas de réponse", { reference: args.reference, error: String(e) });
    return { ok: false, message: "FlexPay ne répond pas. Réessayez dans un instant." };
  }
}

/** Pourquoi un paiement n'est pas passé (affiché au client). */
export type FailReason = "cancelled" | "declined" | "mismatch";

export type CheckResult =
  | { state: "paid"; providerReference?: string }
  | { state: "failed"; reason: FailReason }
  | { state: "pending" };

/**
 * Demande à FlexPay l'état réel d'une transaction (on ne fait jamais confiance au seul callback).
 * Le paiement n'est accepté que si la transaction est bien la nôtre, du bon montant et dans la bonne devise.
 *
 * Statuts FlexPay : 0 réussi, 1 échoué, 2 en attente, 3 à rembourser, 4 remboursé / refusé par l'opérateur, 5 annulé.
 */
export async function checkPayment(
  payment: { orderNumber: string; reference: string },
  expected: { amount: number; currency?: "USD" | "CDF"; startedAt: string },
): Promise<CheckResult> {
  const { orderNumber, reference } = payment;
  if (isMock || orderNumber.startsWith("DEMO-")) {
    if (!demoAllowed) return { state: "pending" };
    return Date.now() - new Date(expected.startedAt).getTime() > 6000 ? { state: "paid" } : { state: "pending" };
  }
  try {
    const res = await fetch(`${CHECK_URL}/check/${encodeURIComponent(orderNumber)}`, {
      headers: { Authorization: `Bearer ${TOKEN}` },
      signal: AbortSignal.timeout(20000),
      cache: "no-store",
    });
    const json = (await res.json().catch(() => ({}))) as {
      code?: string | number;
      message?: string;
      transaction?: { status?: string | number; reference?: string; amount?: string | number; currency?: string };
    };
    const tx = json.transaction;
    // Transaction pas encore connue de FlexPay : on réessaiera.
    if (String(json.code) !== "0" || !tx) return { state: "pending" };

    // FlexPay renvoie soit notre référence, soit son propre numéro de transaction.
    if (tx.reference && tx.reference !== orderNumber && tx.reference !== reference) {
      console.warn("FlexPay: référence inattendue", { orderNumber, reference, got: tx.reference });
      return { state: "pending" };
    }

    const status = String(tx.status ?? "");
    if (status === "2") return { state: "pending" };
    if (status !== "0") {
      // 5 = annulé ; sinon on regarde le message (« cancelled », « annulé »…)
      const cancelled = status === "5" || /cancel|annul/i.test(String(json.message ?? ""));
      return { state: "failed", reason: cancelled ? "cancelled" : "declined" };
    }

    const currency = expected.currency ?? "USD";
    const okAmount = Math.round(Number(tx.amount) * 100) >= Math.round(expected.amount * 100);
    const okCurrency = String(tx.currency ?? "").toUpperCase() === currency;
    if (!okAmount || !okCurrency) {
      console.warn("FlexPay: montant ou devise incorrects", { orderNumber, amount: tx.amount, currency: tx.currency, expected });
      return { state: "failed", reason: "mismatch" };
    }
    return { state: "paid", providerReference: orderNumber };
  } catch {
    return { state: "pending" };
  }
}

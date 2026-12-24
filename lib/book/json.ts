import { jsonrepair } from "jsonrepair";

/** L'écrivain a répondu, mais son texte est cassé ou coupé : message clair pour le studio. */
export const UNREADABLE = "La réponse de l’écrivain est arrivée abîmée. Réessayez dans un instant.";

/**
 * Lit l'objet JSON d'une réponse, même entourée de texte.
 * Une virgule ou un crochet oublié est réparé ; une réponse coupée en route est refusée,
 * pour ne jamais garder un scénario incomplet.
 */
export function jsonOf(raw: string): unknown {
  const a = raw.indexOf("{");
  const b = raw.lastIndexOf("}");
  if (a < 0 || b <= a) throw new Error(UNREADABLE);
  const text = raw.slice(a, b + 1);
  try {
    return JSON.parse(text);
  } catch {
    const after = raw.slice(b + 1).replace(/```/g, "").trim();
    if (after) throw new Error(UNREADABLE);
    try {
      return JSON.parse(jsonrepair(text));
    } catch {
      throw new Error(UNREADABLE);
    }
  }
}

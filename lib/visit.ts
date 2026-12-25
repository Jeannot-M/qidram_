/** Ce que le site retient d'un visiteur, sans compte : l'offre qui l'intéresse
 *  et d'où il est venu la première fois (une pub, Facebook, WhatsApp…). */

export type Interest = "book" | "movie";

/** Dernière offre regardée : l'accueil la montre en premier. */
export const INTEREST_COOKIE = "qd_interest";
/** Première origine du visiteur : rangée dans la commande pour l'admin. */
export const SOURCE_COOKIE = "qd_src";
/** Cookie de connexion admin. Sa valeur est vérifiée dans lib/admin-auth.ts, jamais dans proxy.ts. */
export const ADMIN_COOKIE = "ms_admin";
export const VISIT_MAX_AGE = 60 * 60 * 24 * 30; // 30 jours

/** Sous-domaines des pubs : book.qidram.com → /livre, movie.qidram.com → /film. */
export const SUBDOMAINS: Record<string, { path: string; interest: Interest }> = {
  book: { path: "/livre", interest: "book" },
  movie: { path: "/film", interest: "movie" },
};

const SOURCE_RE = /^[a-z0-9_-]{1,32}$/;

/** Une origine propre (minuscules, courte) ou rien. */
export function cleanSource(raw: string | null | undefined): string | undefined {
  const s = raw?.trim().toLowerCase();
  return s && SOURCE_RE.test(s) ? s : undefined;
}

export function cleanInterest(raw: string | null | undefined): Interest | undefined {
  return raw === "book" || raw === "movie" ? raw : undefined;
}

/** Lit l'origine dans les cookies d'une requête d'API. */
export function sourceFromRequest(request: Request): string | undefined {
  const header = request.headers.get("cookie") ?? "";
  const m = header.match(new RegExp(`(?:^|;\\s*)${SOURCE_COOKIE}=([^;]+)`));
  return cleanSource(m ? decodeURIComponent(m[1]) : undefined);
}

/** Libellé lisible dans l'admin. */
export function sourceLabel(src: string | undefined): string {
  switch (src) {
    case undefined:
      return "Direct";
    case "book":
      return "Pub livre";
    case "movie":
      return "Pub film";
    case "facebook":
    case "fb":
      return "Facebook";
    case "whatsapp":
    case "wa":
      return "WhatsApp";
    case "instagram":
    case "ig":
      return "Instagram";
    case "tiktok":
      return "TikTok";
    default:
      return src;
  }
}

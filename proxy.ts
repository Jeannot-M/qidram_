import { NextResponse, type NextRequest } from "next/server";
import {
  ADMIN_COOKIE,
  cleanInterest,
  cleanSource,
  INTEREST_COOKIE,
  SOURCE_COOKIE,
  SUBDOMAINS,
  VISIT_MAX_AGE,
  type Interest,
} from "@/lib/visit";

/**
 * 1. book.qidram.com et movie.qidram.com (les liens des pubs) renvoient vers
 *    qidram.com/livre et qidram.com/film, en notant d'où vient le visiteur.
 *    On reste sur un seul site : les commandes commencées et le paiement
 *    restent au même endroit.
 * 2. Sur le site, on retient l'offre regardée (l'accueil la montre en premier)
 *    et la première origine du visiteur (rangée dans sa commande).
 * 3. Les pages publiques sont prêtes d'avance ; on choisit ici laquelle servir,
 *    sans changer l'adresse affichée.
 */
export function proxy(request: NextRequest) {
  const url = request.nextUrl;
  const host = request.headers.get("host") ?? url.host;
  const [first, ...rest] = host.split(".");
  const sub = SUBDOMAINS[first.toLowerCase()];

  if (sub && rest.length > 0) {
    const proto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
    const target = new URL(`${proto}://${rest.join(".")}${url.pathname === "/" ? sub.path : url.pathname}${url.search}`);
    if (!target.searchParams.has("via")) target.searchParams.set("via", first.toLowerCase());
    // Réponse écrite à la main : NextResponse.redirect remettrait l'hôte de la requête.
    return new Response(null, { status: 307, headers: { Location: target.toString() } });
  }

  const seen = cleanInterest(request.cookies.get(INTEREST_COOKIE)?.value);
  const ready =
    url.pathname === "/" && seen === "book"
      ? "/accueil-livre"
      : url.pathname === "/commander" && request.cookies.has(ADMIN_COOKIE)
        ? "/commander/essai"
        : undefined;
  const target = url.clone();
  if (ready) target.pathname = ready;
  const res = ready ? NextResponse.rewrite(target) : NextResponse.next();
  const cookie = { path: "/", maxAge: VISIT_MAX_AGE, sameSite: "lax" as const };

  const interest: Interest | undefined = url.pathname.startsWith("/livre")
    ? "book"
    : url.pathname.startsWith("/film") || url.pathname.startsWith("/commander")
      ? "movie"
      : undefined;
  if (interest && seen !== interest) {
    res.cookies.set(INTEREST_COOKIE, interest, cookie);
  }

  // Première origine seulement : la pub qui a amené le client compte, pas sa dixième visite.
  const src = cleanSource(url.searchParams.get("via") ?? url.searchParams.get("utm_source"));
  if (src && !request.cookies.get(SOURCE_COOKIE)) {
    res.cookies.set(SOURCE_COOKIE, src, cookie);
  }

  return res;
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.[a-z0-9]+$).*)"],
};

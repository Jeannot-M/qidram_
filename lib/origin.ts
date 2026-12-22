import "server-only";
import { headers } from "next/headers";

/** Adresse du site pour s'appeler soi-même : SITE_URL en ligne, sinon l'adresse de la requête. */
export async function siteOrigin(): Promise<string> {
  const fixed = process.env.VERCEL ? process.env.SITE_URL?.replace(/\/+$/, "") : undefined;
  if (fixed) return fixed;
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host");
    if (host) return `${h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}`;
  } catch {
    /* hors requête */
  }
  return process.env.SITE_URL?.replace(/\/+$/, "") || "http://localhost:3000";
}

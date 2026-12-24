import "server-only";
import { timingSafeEqual } from "crypto";
import type { Order } from "./types";
import { photoUrl } from "./store";

/**
 * Accès du MCP Qidram (Claude) aux commandes de mariage.
 * Protégé par la clé STUDIO_API_KEY, envoyée en « Authorization: Bearer … ».
 */
export function studioAllowed(req: Request) {
  const key = process.env.STUDIO_API_KEY ?? "";
  if (key.length < 24) return false;
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const a = Buffer.from(got);
  const b = Buffer.from(key);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const denied = () => Response.json({ error: "Clé du studio absente ou fausse." }, { status: 401 });

/** Lien d'image lisible par Higgsfield pendant 24 h (stockage Supabase). */
const link = (o: Order, file?: string) => (file ? photoUrl(o.id, file, 86_400) : Promise.resolve(undefined));

export function summary(o: Order) {
  return {
    id: o.id,
    number: o.number,
    couple: `${o.names.a} & ${o.names.b}`,
    seconds: o.seconds ?? 60,
    format: o.format ?? "16:9",
    render: o.render === "realistic" ? "réaliste" : "animé",
    status: o.status,
    stage: o.wedding?.stage ?? "none",
    paidAt: o.paidAt,
    videoUrl: o.videoUrl,
    scenes: o.wedding?.script?.scenes.length ?? 0,
  };
}

/** Tout le dossier d'un film : lecture, scénario, lieux, fiches et liens des images. */
export async function dossier(o: Order) {
  const w = o.wedding!;
  const places = await Promise.all(
    (w.reading?.places ?? []).map(async (p) => ({ ...p, image: await link(o, w.places?.[p.id]?.file) })),
  );
  return {
    ...summary(o),
    names: o.names,
    story: o.story,
    error: w.error,
    images: {
      photoA: await link(o, o.photos.a),
      photoB: await link(o, o.photos.b),
      faceA: await link(o, w.faces?.a?.file),
      faceB: await link(o, w.faces?.b?.file),
      sheetA: await link(o, w.sheets.a?.file),
      sheetB: await link(o, w.sheets.b?.file),
    },
    reading: w.reading ? { summary: w.reading.summary, moments: w.reading.moments, tone: w.reading.tone, details: w.reading.details } : undefined,
    places,
    script: w.script,
  };
}

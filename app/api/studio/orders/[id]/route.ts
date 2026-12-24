import { after } from "next/server";
import { z } from "zod";
import { kick } from "@/lib/book/engine";
import { siteOrigin } from "@/lib/origin";
import { findByNumber, getOrder, updateOrder } from "@/lib/store";
import { denied, dossier, studioAllowed, summary } from "@/lib/studio-api";
import { redoAsset, startWedding } from "@/lib/wedding/engine";
import { planPreviz } from "@/lib/wedding/previz";

export const dynamic = "force-dynamic";
// Le plan de previz demande une réponse de Claude : on lui laisse le temps.
export const maxDuration = 300;

/** Accepte l'identifiant interne ou le numéro de commande (QD-0042). */
async function find(ref: string) {
  const o = /^[A-Z]{2}-\d+$/i.test(ref) ? await findByNumber(ref.toUpperCase()) : await getOrder(ref);
  return o && o.kind !== "book" ? o : undefined;
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!studioAllowed(req)) return denied();
  const o = await find((await params).id);
  if (!o) return Response.json({ error: "Commande introuvable." }, { status: 404 });
  if (!o.wedding) return Response.json({ ...summary(o), note: "Préparation pas encore lancée : action « start »." });
  return Response.json(await dossier(o));
}

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start") }),
  z.object({ action: z.literal("redo"), asset: z.string().regex(/^(a|b|p\d{1,2})$/) }),
  z.object({ action: z.literal("produce") }),
  z.object({ action: z.literal("previz") }),
  z.object({ action: z.literal("deliver"), videoUrl: z.string().url().refine((u) => /^https?:\/\//.test(u)) }),
]);

/** start : lancer ou relancer la préparation · redo : refaire une image · produce : en création · deliver : film livré. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!studioAllowed(req)) return denied();
  const o = await find((await params).id);
  if (!o) return Response.json({ error: "Commande introuvable." }, { status: 404 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Demande invalide.", detail: parsed.error.issues }, { status: 400 });
  const b = parsed.data;
  const origin = await siteOrigin();

  if (b.action === "previz") {
    const p = await planPreviz(o);
    if (!p.ok) return Response.json({ error: `Previz impossible : ${p.reason}` }, { status: 502 });
    return Response.json({ ...summary((await getOrder(o.id))!), previzScenes: p.scenes });
  }
  if (b.action === "start") await startWedding(o.id);
  else if (b.action === "redo") await redoAsset(o.id, b.asset);
  else if (b.action === "produce")
    await updateOrder(o.id, (x) => {
      if (x.status === "paid") x.status = "in_production";
    });
  else
    await updateOrder(o.id, (x) => {
      x.videoUrl = b.videoUrl;
      x.status = "delivered";
    });

  if (b.action === "start" || b.action === "redo") after(() => kick(origin));
  return Response.json(summary((await getOrder(o.id))!));
}

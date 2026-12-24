import { notFound, redirect } from "next/navigation";
import { after } from "next/server";
import { kick } from "@/lib/book/engine";
import { siteOrigin } from "@/lib/origin";
import type { Metadata } from "next";
import { applyVariantAction, planPrevizAction, redoAssetAction, removeSceneAction, requestVariantsAction, restoreSceneAction, startWeddingAction } from "../../../actions";
import { isAdmin } from "@/lib/admin-auth";
import { getOrder } from "@/lib/store";
import { WEDDING_LABEL } from "../labels";
import WeddingCanvas, { type WeddingView } from "@/components/wedding/WeddingCanvas";

// Le plan de previz demande une réponse de Claude : on lui laisse le temps.
export const maxDuration = 300;

export const metadata: Metadata = { title: "Mariage · Studio Qidram", robots: { index: false, follow: false } };

/** Le canvas d'un couple : photos et histoire → lecture → scénario → fiches et lieux → une carte par scène. */
export default async function WeddingPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) redirect("/admin");
  const { id } = await params;
  const o = await getOrder(id);
  if (!o || o.kind === "book" || !o.wedding) notFound();
  const w = o.wedding;
  // Filet de sécurité : si la préparation attend sans que personne ne travaille dessus, on relance le moteur.
  const idle = !["done", "failed"].includes(w.stage) && (!w.lease || w.lease < new Date().toISOString());
  if (idle) {
    const origin = await siteOrigin();
    after(() => kick(origin));
  }
  const img = (file?: string) => (file ? `/api/admin/photo/${o.id}/${file}?v=${encodeURIComponent(w.updatedAt)}` : undefined);
  const busy = (p?: { file?: string; task?: string }) => !p?.file && !!p?.task;

  const view: WeddingView = {
    id: o.id,
    number: o.number,
    a: o.names.a,
    b: o.names.b,
    seconds: o.seconds ?? 60,
    format: o.format ?? "16:9",
    render: o.render === "realistic" ? "réaliste" : "animé",
    story: o.story,
    stage: w.stage,
    stageLabel: WEDDING_LABEL[w.stage],
    working: !["done", "failed"].includes(w.stage),
    error: w.error,
    photos: { a: img(o.photos.a), b: img(o.photos.b) },
    faces: {
      a: { src: img(w.faces?.a?.file), busy: busy(w.faces?.a) },
      b: { src: img(w.faces?.b?.file), busy: busy(w.faces?.b) },
    },
    variants: Object.fromEntries(
      Object.entries(w.variants ?? {}).map(([k, list]) => [k, list.map((p) => ({ src: img(p.file), busy: !p.file && !p.error, error: p.file ? undefined : p.error }))]),
    ),
    sheets: {
      a: { src: img(w.sheets.a?.file), busy: busy(w.sheets.a) },
      b: { src: img(w.sheets.b?.file), busy: busy(w.sheets.b) },
    },
    reading: w.reading,
    places: (w.reading?.places ?? []).map((p) => ({ ...p, src: img(w.places?.[p.id]?.file), busy: busy(w.places?.[p.id]) })),
    script: w.script,
    previzError: w.previzError,
    removed: (w.removed ?? []).map((x) => ({ at: x.at, index: x.index, narration: x.scene.narration, seconds: x.scene.seconds })),
    log: w.log.map((l) => ({ at: l.at, msg: l.msg, level: l.level })),
  };

  return <WeddingCanvas v={view} restart={startWeddingAction} redo={redoAssetAction} vary={requestVariantsAction} apply={applyVariantAction} plan={planPrevizAction.bind(null, o.id)} remove={removeSceneAction.bind(null, o.id)} restore={restoreSceneAction.bind(null, o.id)} />;
}

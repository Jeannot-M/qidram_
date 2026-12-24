import "server-only";
import { NODES, PICTURE_KEYS } from "@/lib/book/engine";
import type { Stage } from "@/lib/book/types";
import type { LiveBook } from "@/components/book/StudioShell";
import type { Order } from "@/lib/types";

export const STAGE_LABEL: Record<Stage, string> = {
  queued: "En file",
  guard: "Vérification",
  story: "Écriture",
  hero: "Personnage",
  pictures: "Illustrations",
  layout: "Mise en page",
  done: "Livré",
  failed: "Arrêté",
  blocked: "Refusé",
};

export const isWorking = (o: Order) => Boolean(o.job) && !["done", "failed", "blocked"].includes(o.job!.stage);

export const when = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Kinshasa" }).format(new Date(iso));

/** Ce que le studio montre d'un livre : chaque page, avec son image dès qu'elle est dessinée. */
export function liveBook(o: Order): LiveBook {
  const j = o.job!;
  const story = j.story;
  const img = (k: string) => (j.pictures[k]?.file ? `/api/livre/${o.id}/image/${k}.jpg?v=${encodeURIComponent(j.updatedAt)}` : undefined);
  const pages = PICTURE_KEYS.map((k, i) => {
    const pic = j.pictures[k];
    const state = pic?.file ? "done" : j.demo && ["layout", "done"].includes(j.stage) ? "sample" : pic?.task ? "working" : "waiting";
    return {
      key: k,
      label: k === "cover" ? "Couverture" : `Page ${i}`,
      text: k === "cover" ? story?.title : story?.pages[i - 1]?.text,
      img: img(k),
      state: state as LiveBook["pages"][number]["state"],
    };
  });
  return {
    id: o.id,
    number: o.number,
    child: o.book!.child,
    title: story?.title,
    stage: j.stage,
    stageLabel: STAGE_LABEL[j.stage],
    active: isWorking(o),
    demo: j.demo,
    hero: j.hero?.file ? `/api/livre/${o.id}/image/hero.jpg` : undefined,
    done: pages.filter((p) => p.state === "done").length,
    total: pages.length,
    pages,
    log: [...j.log].reverse().slice(0, 8),
    pdf: j.stage === "done" && j.pdf ? `/api/livre/${o.id}/pdf` : undefined,
  };
}

export const stageIndex = (s: Stage) => NODES.findIndex((n) => n.id === s);

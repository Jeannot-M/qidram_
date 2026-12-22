"use client";

import { useEffect, useState } from "react";
import { WHATSAPP } from "@/lib/config";
import type { Stage, ThemeId } from "@/lib/book/types";
import BookCover from "./BookCover";
import Topbar from "./Topbar";

export type TrackedBook = {
  id: string;
  number: string;
  status: string;
  child: string;
  theme: ThemeId;
  book: { stage: Stage; title: string | null; pictures: string[]; total: number; demo: boolean; pdf: string | null } | null;
};

const STEPS: { stages: Stage[]; label: string }[] = [
  { stages: ["queued", "guard", "story"], label: "Nous écrivons son histoire" },
  { stages: ["hero"], label: "Nous dessinons son personnage" },
  { stages: ["pictures"], label: "Nous illustrons chaque page" },
  { stages: ["layout"], label: "Nous mettons le livre en page" },
  { stages: ["done"], label: "Le livre est prêt" },
];

function DownloadIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 4v11m0 0-4.2-4.2M12 15l4.2-4.2M5 19h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const de = (n: string) => (/^[aeiouyéèêàâîïôûh]/i.test(n) ? `d’${n}` : `de ${n}`);

export default function BookTracker({ initial }: { initial: TrackedBook }) {
  const [o, setO] = useState(initial);
  const stage = o.book?.stage;
  const finished = stage === "done" || stage === "failed" || stage === "blocked";

  useEffect(() => {
    if (finished || o.status === "failed" || o.status === "awaiting_payment") return;
    let stop = false;
    const t = setInterval(async () => {
      try {
        const res = await fetch(`/api/orders/${o.id}`, { cache: "no-store" });
        const json = await res.json();
        if (!stop && res.ok) setO((prev) => ({ ...prev, status: json.status, book: json.book }));
      } catch {
        /* réseau instable */
      }
    }, 4000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [finished, o.id, o.status]);

  try {
    localStorage.setItem("melostudio_last_order", JSON.stringify({ id: o.id, number: o.number, names: { a: o.child, b: "" } }));
  } catch {
    /* stockage indisponible */
  }

  const current = STEPS.findIndex((s) => stage && s.stages.includes(stage));
  const pics = o.book?.pictures ?? [];
  const help = WHATSAPP
    ? `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(`Bonjour Qidram, une question sur le livre ${o.number}.`)}`
    : null;

  return (
    <div className="home livre track">
      <div className="wrap">
        <Topbar />
        <div className="track__head">
          <div className="track__cover">
            <BookCover name={o.child} theme={o.theme} />
          </div>
          <div>
            <h1 className="track__title">
              {stage === "done"
                ? `Le livre ${de(o.child)} est prêt`
                : o.status === "awaiting_payment"
                  ? "En attente du paiement"
                  : stage === "failed" || stage === "blocked"
                    ? "Nous vérifions votre livre"
                    : `Le livre ${de(o.child)} se crée`}
            </h1>
            {o.book?.title && <p className="track__book">« {o.book.title} »</p>}
            <p className="track__num">Commande {o.number}</p>
          </div>
        </div>

        {stage === "done" && o.book?.pdf && (
          <div className="track__ready">
            <a className="cta" href={o.book.pdf} download>
              <DownloadIcon />
              Télécharger le livre (PDF)
            </a>
            <p>Album carré de 24 pages. Gardez ce lien : vous pouvez le retélécharger quand vous voulez.</p>
          </div>
        )}

        {(stage === "failed" || stage === "blocked") && (
          <div className="track__issue" role="status">
            <p>La création a besoin d’un petit coup de main de notre équipe. Nous nous en occupons et revenons vers vous très vite, ou vous remboursons.</p>
            {help && (
              <a href={help} target="_blank" rel="noreferrer" className="paybox__help">
                Écrivez-nous sur WhatsApp
              </a>
            )}
          </div>
        )}

        {o.status !== "awaiting_payment" && stage !== "failed" && stage !== "blocked" && (
          <ol className="track__steps" aria-label="Étapes de création">
            {STEPS.map((s, i) => (
              <li key={s.label} data-state={i < current || stage === "done" ? "done" : i === current ? "now" : "next"}>
                <span className="track__dot" aria-hidden="true" />
                <span>
                  {s.label}
                  {s.stages.includes("pictures") && i === current && o.book ? ` (${pics.length}/${o.book.total})` : ""}
                </span>
              </li>
            ))}
          </ol>
        )}

        {pics.length > 0 && (
          <section className="track__pages" aria-label="Les pages déjà dessinées">
            <h2>Les pages déjà dessinées</h2>
            <ul>
              {pics.map((k) => (
                <li key={k}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/livre/${o.id}/image/${k}.jpg`} alt={k === "cover" ? "La couverture" : `Page ${Number(k.slice(1))}`} loading="lazy" />
                </li>
              ))}
            </ul>
          </section>
        )}

        {o.book?.demo && stage !== "done" && <p className="track__demo">Mode démonstration : illustrations d’exemple.</p>}
        {stage !== "done" && !finished && o.status !== "awaiting_payment" && (
          <p className="track__wait">Vous pouvez fermer cette page : le livre continue de se créer, et vous le retrouverez ici avec votre numéro de commande.</p>
        )}
      </div>
    </div>
  );
}

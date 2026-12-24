"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";

/** Même clé que la commande vidéo (WeddingComposer) : la commande commencée. */
const VIDEO_DRAFT = "qidram-commande-video";

type Draft = { nameA?: string; nameB?: string };

const subscribe = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
};
const readDraft = () => {
  try {
    return localStorage.getItem(VIDEO_DRAFT);
  } catch {
    return null; // Navigateur privé.
  }
};

/** Sur l'accueil : « Reprendre votre film » si le visiteur avait commencé une commande. */
export default function ResumeBanner() {
  const raw = useSyncExternalStore(subscribe, readDraft, () => null);
  let draft: Draft | null = null;
  try {
    draft = raw ? (JSON.parse(raw) as Draft) : null;
  } catch {
    draft = null;
  }
  if (!draft || !(draft.nameA || draft.nameB)) return null;
  const who = [draft.nameA, draft.nameB].filter(Boolean).join(" & ");

  return (
    <Link href="/commander" className="resume">
      <span className="resume__text">
        <strong className="resume__long">Votre film pour {who} vous attend.</strong>
        <small className="resume__short">Votre film en cours</small>
        <strong className="resume__short">{who}</strong>
        <span>Reprenez là où vous vous étiez arrêté.</span>
      </span>
      <span className="resume__go">
        Reprendre
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M5 12h14m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </Link>
  );
}

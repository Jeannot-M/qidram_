"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { BRAND, DELIVERY, WHATSAPP } from "@/lib/config";
import WhatsAppIcon from "./WhatsAppIcon";
import type { OrderStatus } from "@/lib/types";

export type TrackedOrder = {
  id: string;
  number: string;
  status: OrderStatus;
  queue: number | null;
  names: { a: string; b: string };
  length: string;
  price: number;
  payPhone: string;
  videoUrl: string | null;
  mock: boolean;
};

const STORAGE_KEY = "melostudio_last_order";

function BrandMark() {
  return (
    <span className="brand__mark" aria-hidden="true">
      <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
        <path
          d="M5.2 3.6c0-.72.78-1.17 1.4-.81l6.4 3.7a.93.93 0 0 1 0 1.62l-6.4 3.7a.93.93 0 0 1-1.4-.81V3.6Z"
          fill="currentColor"
        />
      </svg>
    </span>
  );
}

function DownloadIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 4v11m0 0-4.2-4.2M12 15l4.2-4.2M5 19h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="9" y="9" width="11" height="11" rx="2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function CheckSmallIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3.2 8.2 6.5 11.5 12.8 4.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function isDirectVideo(url: string | null) {
  if (!url) return false;
  return /\.(mp4|webm|mov)(\?.*)?$/i.test(url);
}

const noSubscribe = () => () => {};

export default function OrderTracker({ initial }: { initial: TrackedOrder }) {
  const [data, setData] = useState<TrackedOrder>(initial);
  const [copied, setCopied] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Garde la commande en mémoire sur ce téléphone pour y revenir en un geste.
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ id: data.id, number: data.number, names: data.names }),
      );
    } catch {
      /* stockage local indisponible */
    }
  }, [data.id, data.number, data.names]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch(`/api/orders/${data.id}`, { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as TrackedOrder;
        setData(json);
      }
    } catch {
      /* réseau instable */
    } finally {
      setRefreshing(false);
    }
  }, [data.id]);

  // Actualisation automatique tant que la vidéo n'est pas encore prête.
  useEffect(() => {
    if (data.status === "delivered" || data.status === "failed") return;
    const interval = setInterval(refresh, 15000);
    return () => clearInterval(interval);
  }, [data.status, refresh]);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(data.number);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* presse-papiers non autorisé */
    }
  }

  // Adresse du site : vide côté serveur, puis complétée dans le navigateur (sinon le lien WhatsApp reste sans adresse).
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => "");
  const pageUrl = origin ? `${origin}/suivi/${data.id}` : "";
  const waNumber = WHATSAPP;
  const waText =
    data.status === "delivered" && data.videoUrl
      ? `Voici notre vidéo Melostudio (${data.number}) — ${data.names.a} & ${data.names.b} : ${data.videoUrl}`
      : `Bonjour Melostudio, voici mon code de commande ${data.number} (${data.names.a} & ${data.names.b}). Lien de suivi : ${pageUrl}`;
  const waHref = waNumber
    ? `https://wa.me/${waNumber}?text=${encodeURIComponent(waText)}`
    : `https://wa.me/?text=${encodeURIComponent(waText)}`;

  const isPaid = data.status === "paid" || data.status === "in_production" || data.status === "delivered";
  const isCreating = data.status === "in_production" || data.status === "delivered";
  const isReady = data.status === "delivered";

  return (
    <div className="tracker">
      <div className="topbar">
        <Link href="/" className="brand">
          <BrandMark />
          <span>{BRAND}</span>
        </Link>
        <Link href="/suivi" className="topbar__link">
          Autre code
        </Link>
      </div>

      <section className="ticket" aria-label="Code de commande">
        <span className="ticket__eyebrow">Votre code de commande</span>
        <div className="ticket__row">
          <strong className="ticket__code">{data.number}</strong>
          <button type="button" className="ticket__copy" onClick={copyCode}>
            {copied ? <CheckSmallIcon /> : <CopyIcon />}
            <span>{copied ? "Copié" : "Copier"}</span>
          </button>
        </div>
        <p className="ticket__meta">
          {data.names.a} &amp; {data.names.b} · {data.length} ({data.price} $)
        </p>
        {data.mock && <p className="ticket__mock">Mode démonstration</p>}
      </section>

      {isReady ? (
        <section className="ready-card" aria-live="polite">
          <span className="ready-card__badge">Création terminée</span>
          <h1>Votre vidéo est prête</h1>
          <p>Vous pouvez la télécharger maintenant ou l’ouvrir directement sur WhatsApp.</p>

          {isDirectVideo(data.videoUrl) && (
            <div className="video-box">
              <video controls playsInline preload="metadata" src={data.videoUrl!} />
            </div>
          )}

          {data.videoUrl ? (
            <div className="tracker__actions">
              <a
                href={data.videoUrl}
                download={`${data.number}-${data.names.a}-${data.names.b}.mp4`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn--icon"
              >
                <DownloadIcon />
                <span>Télécharger ma vidéo</span>
              </a>
              <a href={waHref} target="_blank" rel="noopener noreferrer" className="btn btn--wa btn--icon">
                <WhatsAppIcon />
                <span>Ouvrir sur WhatsApp</span>
              </a>
            </div>
          ) : (
            <div className="tracker__actions">
              <a href={waHref} target="_blank" rel="noopener noreferrer" className="btn btn--wa btn--icon">
                <WhatsAppIcon />
                <span>Recevoir sur WhatsApp</span>
              </a>
            </div>
          )}
        </section>
      ) : (
        <section className="wait-card" aria-live="polite">
          <h1>
            {data.status === "in_production"
              ? "Votre vidéo est en création"
              : data.status === "paid"
                ? "Vous êtes dans la file d’attente"
                : data.status === "failed"
                  ? "Paiement non confirmé"
                  : "En attente du paiement"}
          </h1>
          <p>
            {data.status === "in_production"
              ? "Nous assemblons actuellement vos photos et votre histoire. Dès que c’est fini, le bouton de téléchargement apparaîtra ici."
              : data.status === "paid"
                ? `Votre paiement est confirmé. Délai habituel : ${DELIVERY}. Gardez votre code pour revenir ici à tout moment.`
                : "Dès que votre paiement est validé, votre commande passe automatiquement dans la file."}
          </p>

          {data.queue && (
            <div className="queue-pill">
              <span className="queue-pill__dot" aria-hidden="true" />
              <span>Position actuelle : n° {data.queue} dans la file</span>
            </div>
          )}

          <ol className="timeline">
            <li className={`timeline__step${isPaid ? " is-done" : " is-active"}`}>
              <span className="timeline__dot">{isPaid ? <CheckSmallIcon /> : "1"}</span>
              <div>
                <b>Paiement confirmé</b>
                <span>Commande enregistrée avec vos 2 photos</span>
              </div>
            </li>
            <li className={`timeline__step${isReady ? " is-done" : isPaid ? " is-active" : ""}`}>
              <span className="timeline__dot">{isReady ? <CheckSmallIcon /> : "2"}</span>
              <div>
                <b>{isCreating && !isReady ? "Création en cours" : "Création de votre vidéo"}</b>
                <span>Production sur mesure par Melostudio ({DELIVERY})</span>
              </div>
            </li>
            <li className={`timeline__step${isReady ? " is-done" : ""}`}>
              <span className="timeline__dot">{isReady ? <CheckSmallIcon /> : "3"}</span>
              <div>
                <b>Téléchargement &amp; WhatsApp</b>
                <span>Votre vidéo sera disponible ici dès qu’elle est prête</span>
              </div>
            </li>
          </ol>

          <div className="tracker__actions">
            <a href={waHref} target="_blank" rel="noopener noreferrer" className="btn btn--wa btn--icon">
              <WhatsAppIcon />
              <span>Garder mon lien sur WhatsApp</span>
            </a>
            <button type="button" className="btn btn--ghost" onClick={refresh} disabled={refreshing}>
              {refreshing ? "Vérification…" : "Actualiser l’état"}
            </button>
          </div>
          <p className="fineprint">
            Cette page se met à jour automatiquement. Nous vous prévenons aussi au {data.payPhone}.
          </p>
        </section>
      )}
    </div>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useSyncExternalStore } from "react";
import { BRAND } from "@/lib/config";

type SavedOrder = {
  id: string;
  number: string;
  names?: { a: string; b: string };
};

const STORAGE_KEY = "melostudio_last_order";

function subscribeStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function readSavedRaw(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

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

export default function SuiviLookup() {
  const router = useRouter();
  const raw = useSyncExternalStore(subscribeStorage, readSavedRaw, () => null);
  const saved = useMemo<SavedOrder | null>(() => {
    try {
      const parsed = raw ? (JSON.parse(raw) as SavedOrder) : null;
      return parsed?.id && parsed?.number ? parsed : null;
    } catch {
      return null;
    }
  }, [raw]);
  const [code, setCode] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/orders/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, phone }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Commande introuvable.");
        return;
      }
      router.push(`/suivi/${json.id}`);
    } catch {
      setError("Pas de connexion. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="topbar">
        <Link href="/" className="brand">
          <BrandMark />
          <span>{BRAND}</span>
        </Link>
        <Link href="/" className="topbar__link">
          Commander
        </Link>
      </div>

      <header className="intro">
        <h1>Suivre ma vidéo</h1>
        <p>Retrouvez l’avancement de votre création et téléchargez votre vidéo dès qu’elle est prête.</p>
      </header>

      {saved && (
        <section className="saved-order">
          <div>
            <span className="saved-order__label">Dernière commande sur ce téléphone</span>
            <strong className="saved-order__code">
              {saved.number}
              {saved.names ? ` · ${saved.names.a} & ${saved.names.b}` : ""}
            </strong>
          </div>
          <Link href={`/suivi/${saved.id}`} className="btn">
            Ouvrir mon suivi
          </Link>
        </section>
      )}

      <form onSubmit={submit} className="block" noValidate>
        <label className="field-label" htmlFor="lookup-code">
          Code de commande
        </label>
        <input
          id="lookup-code"
          className="input"
          placeholder="Ex : MS-0001"
          autoCapitalize="characters"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 16))}
        />

        <div className="block">
          <label className="field-label" htmlFor="lookup-phone">
            Numéro mobile money utilisé
          </label>
          <input
            id="lookup-phone"
            className="input"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="0812345678"
            value={phone}
            onChange={(e) => setPhone(e.target.value.slice(0, 20))}
          />
        </div>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="btn" disabled={busy}>
          {busy ? "Recherche…" : "Voir ma commande"}
        </button>
      </form>
    </div>
  );
}

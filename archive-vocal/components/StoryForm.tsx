"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { BRAND, CONDITIONS, DELIVERY, PLANS, STORY_MAX, STORY_MIN, type PlanId } from "@/lib/config";
import { Showcase } from "./HomeSections";
import VoiceRecorder, { type Voice } from "./VoiceRecorder";

type Slot = "a" | "b";
type Phase = "form" | "paying" | "failed" | "done";

/** Réduit une photo (1400 px max, JPEG) pour économiser la data. */
async function shrink(file: File): Promise<File> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    if (blob) return new File([blob], "photo.jpg", { type: "image/jpeg" });
  } catch {
    /* format non lu par ce navigateur : on garde l'original s'il est assez léger */
  }
  if (file.size > 8 * 1024 * 1024) throw new Error("Cette photo est trop lourde. Choisissez-en une autre.");
  return file;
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

/** Un tirage photo : l'image au-dessus, le prénom écrit dans la marge blanche. */
function Print({
  label,
  name,
  autoComplete,
  file,
  value,
  tried,
  onPick,
  onName,
}: {
  label: string;
  name: string;
  autoComplete: string;
  file?: File;
  value: string;
  tried: boolean;
  onPick: (f: File) => void;
  onName: (v: string) => void;
}) {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : ""), [file]);
  useEffect(() => () => (url ? URL.revokeObjectURL(url) : undefined), [url]);
  return (
    <div className="print">
      <label className="print__photo" data-missing={tried && !file}>
        <input
          type="file"
          accept="image/*"
          className="sr-only"
          aria-label={file ? `Changer : ${label}` : label}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onPick(f);
            e.target.value = "";
          }}
        />
        {file ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" />
        ) : (
          <span className="print__empty">
            <svg width="30" height="30" viewBox="0 0 30 30" fill="none" aria-hidden="true">
              <path d="M15 4v22M4 15h22" stroke="currentColor" strokeWidth="3" />
            </svg>
            {label}
          </span>
        )}
      </label>
      <input
        className="print__name"
        aria-label={name}
        placeholder={name}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onName(e.target.value.slice(0, 40))}
        aria-invalid={tried && !value.trim()}
      />
    </div>
  );
}

/** Les étapes annoncées en haut ; chaque partie du formulaire porte le même numéro. */
const STEPS = [
  { href: "#etape-1", text: "Ajoutez vos deux photos" },
  { href: "#etape-2", text: "Racontez votre rencontre" },
  { href: "#etape-3", text: "Choisissez la durée" },
  { href: "#etape-4", text: "Payez par mobile money" },
];

function Num({ n }: { n: number }) {
  return (
    <span className="num">
      <span className="sr-only">Étape </span>
      {n}
    </span>
  );
}

export default function StoryForm() {
  const router = useRouter();
  const [photos, setPhotos] = useState<Partial<Record<Slot, File>>>({});
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [story, setStory] = useState("");
  const [voice, setVoice] = useState<Voice | null>(null);
  const [recording, setRecording] = useState(false);
  const [plan, setPlan] = useState<PlanId>("histoire");
  const [phone, setPhone] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<Phase>("form");
  const [order, setOrder] = useState<{ id: string; number: string; mock: boolean } | null>(null);
  const topRef = useRef<HTMLDivElement>(null);

  const price = PLANS.find((p) => p.id === plan)!.price;
  const phoneOk = /^(\+?243|0)?\d{9}$/.test(phone.replace(/[\s.-]/g, ""));
  const storyLen = story.trim().length;

  const missing = [
    !photos.a && "votre photo",
    !a.trim() && "votre prénom",
    !photos.b && "sa photo",
    !b.trim() && "son prénom",
    recording && "la fin de votre vocal (appuyez sur Terminer)",
    !recording && !voice && storyLen < STORY_MIN && "votre histoire",
    !phoneOk && "le numéro mobile money",
    !accepted && "l'accord sur les conditions",
  ].filter(Boolean) as string[];

  useEffect(() => {
    if (phase !== "form") topRef.current?.scrollIntoView({ block: "start" });
  }, [phase]);

  async function pick(slot: Slot, f: File) {
    setError("");
    try {
      const small = await shrink(f);
      setPhotos((p) => ({ ...p, [slot]: small }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Photo illisible.");
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    setError("");
    if (missing.length) {
      setError(`Il manque : ${missing.join(", ")}.`);
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.set("a", a);
      fd.set("b", b);
      fd.set("story", story);
      if (voice) {
        fd.set("voice", voice.blob, "voice");
        fd.set("voice_seconds", String(voice.seconds));
      }
      fd.set("plan", plan);
      fd.set("phone", phone);
      fd.set("accepted", "oui");
      fd.set("photo_a", photos.a!);
      fd.set("photo_b", photos.b!);
      const res = await fetch("/api/orders", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "L'envoi a échoué. Réessayez.");
        return;
      }
      setOrder({ id: json.id, number: json.number, mock: json.mock });
      if (json.paymentStarted) {
        setPhase("paying");
      } else {
        setError(json.error ?? "Le paiement n'a pas pu démarrer.");
        setPhase("failed");
      }
    } catch {
      setError("Pas de connexion. Vos informations sont toujours là : réessayez.");
    } finally {
      setBusy(false);
    }
  }

  // Attente de la confirmation du paiement sur le téléphone.
  useEffect(() => {
    if (phase !== "paying" || !order) return;
    let stop = false;
    const startedAt = Date.now();
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const res = await fetch(`/api/orders/${order.id}`, { cache: "no-store" });
        const json = await res.json();
        if (stop) return;
        if (json.status === "paid" || json.status === "in_production" || json.status === "delivered") {
          try {
            localStorage.setItem(
              "melostudio_last_order",
              JSON.stringify({ id: order.id, number: order.number, names: { a: a.trim(), b: b.trim() } }),
            );
          } catch {
            /* stockage local indisponible */
          }
          setPhase("done");
          router.push(`/suivi/${order.id}`);
          return;
        }
        if (json.status === "failed") {
          setError("Le paiement a été refusé ou annulé.");
          setPhase("failed");
          return;
        }
      } catch {
        /* réseau instable : on réessaie */
      }
      if (Date.now() - startedAt > 4 * 60 * 1000) {
        setError("Nous n'avons pas reçu la confirmation du paiement.");
        setPhase("failed");
        return;
      }
      timer = setTimeout(tick, 3000);
    };
    timer = setTimeout(tick, 2500);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [phase, order]);

  async function retry() {
    if (!order) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/orders/${order.id}/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Impossible de relancer le paiement.");
        return;
      }
      setPhase("paying");
    } catch {
      setError("Pas de connexion. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  const brand = (
    <div ref={topRef} className="topbar">
      <Link href="/" className="brand">
        <BrandMark />
        <span>{BRAND}</span>
      </Link>
      <Link href="/suivi" className="topbar__link">
        Ma commande
      </Link>
    </div>
  );

  if (phase === "paying" && order) {
    return (
      <>
        {brand}
        <div className="state" role="status" aria-live="polite">
          <h1>Confirmez sur votre téléphone</h1>
          <p>
            Une demande de paiement de {price} $ arrive sur le {phone}. Ouvrez-la et entrez votre code secret.
          </p>
          <div className="spinner" aria-hidden="true" />
          {order.mock && <p>Mode démonstration : aucun argent n’est demandé.</p>}
          <p>Ne fermez pas cette page.</p>
        </div>
      </>
    );
  }

  if (phase === "failed" && order) {
    return (
      <>
        {brand}
        <div className="state">
          <h1>Le paiement n’a pas abouti</h1>
          <p>{error || "Vérifiez votre numéro et votre solde, puis réessayez."} Vos photos et votre histoire sont bien reçues.</p>
          <div className="retry">
            <label className="field-label" htmlFor="retry-phone">
              Numéro mobile money
            </label>
            <input id="retry-phone" className="input" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <button className="btn" onClick={retry} disabled={busy}>
            {busy ? "Un instant…" : `Payer ${price} $`}
          </button>
        </div>
      </>
    );
  }

  if (phase === "done" && order) {
    return (
      <>
        {brand}
        <div className="state">
          <h1>Merci, c’est reçu</h1>
          <p>Votre paiement est confirmé et vous êtes dans la file d’attente.</p>
          <div className="number">{order.number}</div>
          <p>
            Gardez ce numéro. Nous vous contactons au {phone} dès que votre vidéo est prête (délai habituel : {DELIVERY}).
          </p>
          <Link href={`/suivi/${order.id}`} className="btn">
            Accéder à mon espace de suivi
          </Link>
        </div>
      </>
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <header className="hero">
        <div className="hero__in">
          {brand}
          <h1>Votre histoire d’amour, en vidéo</h1>
          <section className="guide" aria-labelledby="guide-title">
            <p className="guide__lead">Vous nous racontez votre rencontre, nous en faisons un petit film à offrir.</p>
            <h2 id="guide-title">Comment ça marche</h2>
            <ol>
              {STEPS.map((s, i) => (
                <li key={s.href}>
                  <a href={s.href}>
                    <span className="num" aria-hidden="true">
                      {i + 1}
                    </span>
                    {s.text}
                  </a>
                </li>
              ))}
            </ol>
            <p className="guide__end">
              <BrandMark />
              <span>Votre vidéo est prête en {DELIVERY}, ici, dans «&nbsp;Ma commande&nbsp;».</span>
            </p>
          </section>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="hero__photo"
            src="/couple-720.webp"
            srcSet="/couple-720.webp 720w, /couple-1200.webp 1200w"
            sizes="(min-width: 56rem) 50vw, 60vw"
            width={720}
            height={693}
            fetchPriority="high"
            alt="Un couple en pagne rit et danse pendant une fête dans une cour"
          />
          <div className="first" id="etape-1">
          <h2 className="step">
            <Num n={1} />
            Vos deux photos
          </h2>
          <div className="prints">
            <Print
              label="Votre photo"
              name="Votre prénom"
              autoComplete="given-name"
              file={photos.a}
              value={a}
              tried={tried}
              onPick={(f) => pick("a", f)}
              onName={setA}
            />
            <Print
              label="Sa photo"
              name="Son prénom"
              autoComplete="off"
              file={photos.b}
              value={b}
              tried={tried}
              onPick={(f) => pick("b", f)}
              onName={setB}
            />
          </div>
          </div>
        </div>
      </header>

      <Showcase />

      <section className="ask" id="etape-2">
        <label className="step" htmlFor="story">
          <Num n={2} />
          <span>Comment vous êtes-vous rencontrés&nbsp;?</span>
        </label>
        <div className="storybox" data-invalid={tried && !voice && !recording && storyLen < STORY_MIN}>
          <textarea
            id="story"
            className="textarea"
            placeholder={recording ? "On vous écoute…" : voice ? "Un détail à ajouter ?" : "Écrivez, ou appuyez sur Parler. C’était un dimanche, à Matonge…"}
            value={story}
            onChange={(e) => setStory(e.target.value.slice(0, STORY_MAX))}
            aria-invalid={tried && !voice && !recording && storyLen < STORY_MIN}
            aria-describedby="story-count"
          />
          <VoiceRecorder
            voice={voice}
            onVoice={setVoice}
            onRecording={setRecording}
            onText={(t) => setStory((s) => (s.trim() ? `${s.trimEnd()}\n\n${t}` : t).slice(0, STORY_MAX))}
          />
        </div>
        <p id="story-count" className="counter" aria-live="polite">
          {!voice && storyLen > 0 && storyLen < STORY_MIN && "Encore quelques mots…"}
          {story.length > STORY_MAX - 300 && `${story.length} / ${STORY_MAX}`}
        </p>
      </section>

      <fieldset className="ask prices" id="etape-3">
        <legend>
          <span className="step">
            <Num n={3} />
            Quelle durée&nbsp;?
          </span>
        </legend>
        <div className="prices__row">
          {PLANS.map((p) => (
            <label key={p.id}>
              <input type="radio" name="plan" className="sr-only" checked={plan === p.id} onChange={() => setPlan(p.id)} />
              <span className="prices__cell">
                <b>{p.price}&nbsp;$</b>
                <span>{p.length}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <section className="ask" id="etape-4">
        <label className="step" htmlFor="phone">
          <Num n={4} />
          <span>Votre numéro mobile money</span>
        </label>
        <p id="phone-help" className="ask__help">
          La demande de paiement arrive sur ce téléphone. Vous la confirmez avec votre code secret.
        </p>
        <input
          id="phone"
          className="input"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          aria-describedby="phone-help"
          placeholder="0812345678"
          value={phone}
          onChange={(e) => setPhone(e.target.value.slice(0, 20))}
          aria-invalid={(tried || phone.length > 9) && !phoneOk}
        />
        {(tried || phone.length > 9) && !phoneOk && <p className="field-error">Ce numéro semble incomplet.</p>}
      </section>

      <div className="agree">
        <label className="check">
          <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
          <span>J’accepte les conditions</span>
        </label>
        <details>
          <summary>Lire les conditions</summary>
          <ul>
            {CONDITIONS.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </details>
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <button type="submit" className="btn" disabled={busy}>
        {busy ? "Envoi en cours…" : `Payer ${price} $`}
      </button>
      <p className="fineprint">Vidéo prête en {DELIVERY} d’habitude. Remboursé si nous ne pouvons pas la créer.</p>
    </form>
  );
}

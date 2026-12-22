"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BASE_PRICE, BRAND, CONDITIONS, DELIVERY, lengthLabel, MAX_SECONDS, MIN_SECONDS, MOMENTS, priceFor, STEP_PRICE, STEP_SECONDS, STORY_MAX, STORY_MIN, WHATSAPP } from "@/lib/config";
import { Showcase } from "./HomeSections";
import HowIcon from "./HowIcons";
import WhatsAppIcon from "./WhatsAppIcon";

type Slot = "a" | "b";
type Phase = "form" | "paying" | "failed" | "done";

/** Ligne de confiance sous le paiement : qui encaisse, avec quoi on paie. */
function Trust() {
  return (
    <div className="trust">
      <p className="trust__secure">
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="11" width="16" height="10" rx="2" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </svg>
        Paiement sécurisé par FlexPay
      </p>
      <ul className="trust__ops" aria-label="Moyens de paiement acceptés">
        <li>M-Pesa</li>
        <li>Orange Money</li>
        <li>Airtel Money</li>
      </ul>
      <p className="trust__note">Remboursé si nous ne pouvons pas créer votre vidéo.</p>
    </div>
  );
}

/** Temps laissé au client pour valider sur son téléphone. */
const PAY_WINDOW = 4 * 60 * 1000;

/** 0812345678 / 243812345678 -> +243 81 234 5678 */
function displayPhone(input: string) {
  let d = input.replace(/\D/g, "");
  if (d.startsWith("243")) d = d.slice(3);
  if (d.startsWith("0")) d = d.slice(1);
  return d.length === 9 ? `+243 ${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5)}` : input;
}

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
  // Au-delà de 2 Mo l'envoi risque de dépasser la limite de Vercel (4,5 Mo par requête)
  if (file.size > 2 * 1024 * 1024) throw new Error("Cette photo est trop lourde. Choisissez-en une autre.");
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

const HOW = [
  { icon: "photos", title: "Ajoutez vos deux photos", text: "La vôtre et celle de la personne que vous aimez." },
  { icon: "story", title: "Racontez votre rencontre", text: "Le lieu, le jour, ce que vous avez ressenti. Avec vos mots à vous." },
  { icon: "length", title: "Choisissez la durée", text: "C’est vous qui décidez, à partir d’une minute. Vous payez par mobile money." },
  { icon: "gift", title: "Recevez votre film", text: `En ${DELIVERY}, il est prêt à offrir.` },
] as const;

const STEP_TITLES = ["Vos deux photos", "Votre histoire", "La durée", "Le paiement"];

const WA_LINK =
  WHATSAPP && `https://wa.me/${WHATSAPP}?text=${encodeURIComponent("Bonjour Qidram, je voudrais une vidéo de notre histoire d’amour.")}`;

const ICONS = {
  back: "M15 5l-7 7 7 7",
  close: "M6 6l12 12M18 6L6 18",
  next: "M5 12h14m0 0-6-6m6 6-6 6",
  minus: "M5 12h14",
  plus: "M12 5v14M5 12h14",
};

function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d={ICONS[name]} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function StoryForm({ know, bouquets, page = false }: { know?: ReactNode; bouquets?: ReactNode; page?: boolean }) {
  const router = useRouter();
  const [photos, setPhotos] = useState<Partial<Record<Slot, File>>>({});
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [story, setStory] = useState("");
  const [seconds, setSeconds] = useState(MIN_SECONDS);
  const [phone, setPhone] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [step, setStep] = useState(0);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<Phase>("form");
  const [order, setOrder] = useState<{ id: string; number: string; mock: boolean } | null>(null);
  /** Pourquoi le paiement n'est pas passé : annulé, refusé, pas de réponse, montant, ou démarrage. */
  const [failReason, setFailReason] = useState<"cancelled" | "declined" | "mismatch" | "expired" | "start" | null>(null);
  const [waitStart, setWaitStart] = useState(0);
  const [now, setNow] = useState(0);
  const topRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  const price = priceFor(seconds);
  const phoneOk = /^(\+?243|0)?\d{9}$/.test(phone.replace(/[\s.-]/g, ""));
  const storyLen = story.trim().length;

  // Ce qui manque, étape par étape.
  const problems = [
    [!photos.a && "votre photo", !a.trim() && "votre prénom", !photos.b && "sa photo", !b.trim() && "son prénom"],
    [storyLen < STORY_MIN && "votre histoire (encore quelques mots)"],
    [], // la durée a toujours une valeur
    [!phoneOk && "le numéro mobile money", !accepted && "l'accord sur les conditions"],
  ].map((list) => list.filter(Boolean) as string[]);

  useEffect(() => {
    if (phase !== "form") topRef.current?.scrollIntoView({ block: "start" });
  }, [phase]);

  function go(n: number) {
    setStep(n);
    setTried(false);
    setError("");
    requestAnimationFrame(() => {
      bodyRef.current?.scrollTo({ top: 0 });
      if (page) window.scrollTo({ top: 0 });
      titleRef.current?.focus({ preventScroll: true });
    });
  }

  async function pick(slot: Slot, f: File) {
    setError("");
    try {
      const small = await shrink(f);
      setPhotos((p) => ({ ...p, [slot]: small }));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Photo illisible.");
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    // Tant qu'on n'est pas au paiement, « Continuer » passe à l'étape suivante.
    if (step < 3) {
      if (problems[step].length) {
        setTried(true);
        setError(`Il manque : ${problems[step].join(", ")}.`);
        return;
      }
      go(step + 1);
      return;
    }
    const first = problems.findIndex((list) => list.length);
    if (first !== -1) {
      if (first < 3) go(first);
      setTried(true);
      setError(`Il manque : ${problems[first].join(", ")}.`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const fd = new FormData();
      fd.set("a", a);
      fd.set("b", b);
      fd.set("story", story);
      fd.set("seconds", String(seconds));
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
        setWaitStart(Date.now());
        setPhase("paying");
      } else {
        setError(json.error ?? "Le paiement n'a pas pu démarrer.");
        setFailReason("start");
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
          setError("");
          setFailReason(json.failReason ?? "declined");
          setPhase("failed");
          return;
        }
      } catch {
        /* réseau instable : on réessaie */
      }
      if (Date.now() - startedAt > PAY_WINDOW) {
        setError("");
        setFailReason("expired");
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
  }, [phase, order, a, b, router]);

  useEffect(() => {
    if (phase !== "paying") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [phase]);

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
      setFailReason(null);
      setWaitStart(Date.now());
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
    const left = Math.max(0, PAY_WINDOW - ((now || waitStart) - waitStart));
    const mm = Math.floor(left / 60000);
    const ss = String(Math.floor((left % 60000) / 1000)).padStart(2, "0");
    return (
      <div className="page">
        {brand}
        <div className="paybox" role="status" aria-live="polite">
          <p className="paybox__kicker">Commande {order.number}</p>
          <h1 className="paybox__title">Validez sur votre téléphone</h1>

          <div className="paybox__ticket">
            <span>Montant</span>
            <b>{price}&nbsp;$</b>
            <span>Téléphone</span>
            <b>{displayPhone(phone)}</b>
          </div>

          <p className="paybox__lead">Une demande de paiement vient d’arriver sur ce téléphone. Entrez votre code secret pour valider.</p>

          <div className="paybox__wait">
            <span className="paybox__dot" aria-hidden="true" />
            <span>En attente de votre confirmation</span>
            <span className="paybox__time" aria-label={`Temps restant ${mm} minutes ${ss} secondes`}>{mm}:{ss}</span>
          </div>
          <div className="paybox__bar" aria-hidden="true">
            <span style={{ transform: `scaleX(${left / PAY_WINDOW})` }} />
          </div>

          {order.mock && <p className="paybox__note">Mode démonstration : aucun argent n’est demandé.</p>}

          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => {
              setError("");
              setFailReason(null);
              setPhase("failed");
            }}
          >
            Rien reçu ? Changer de numéro
          </button>
          <Trust />
        </div>
      </div>
    );
  }

  if (phase === "failed" && order) {
    const copy = {
      cancelled: { title: "Paiement annulé", text: "Vous avez annulé la demande. Aucun argent n’a été retiré." },
      declined: { title: "Paiement refusé", text: "L’opérateur a refusé le paiement. Vérifiez votre solde (en dollars) et votre code secret, puis réessayez." },
      expired: { title: "Pas de réponse", text: "La demande n’a pas été validée à temps. Si vous l’avez validée, votre commande se mettra à jour toute seule ; sinon, réessayez." },
      mismatch: { title: "Paiement incomplet", text: "Le montant reçu ne correspond pas à votre commande. Contactez-nous avec votre numéro de commande." },
      start: { title: "Le paiement n’a pas démarré", text: error || "La demande n’a pas pu être envoyée. Vérifiez le numéro et réessayez." },
    } as const;
    const msg = failReason ? copy[failReason] : { title: "Changer de numéro", text: "Entrez le numéro mobile money qui va payer, nous renvoyons la demande." };
    return (
      <div className="page">
        {brand}
        <div className="paybox">
          <p className="paybox__kicker">Commande {order.number}</p>
          <h1 className="paybox__title">{msg.title}</h1>
          <p className="paybox__lead">{msg.text}</p>
          <p className="paybox__safe">Vos photos et votre histoire sont bien reçues, rien n’est perdu.</p>

          <label className="sheet__label" htmlFor="retry-phone">
            Numéro mobile money
          </label>
          <div className="phone-field">
            <span className="phone-field__prefix" aria-hidden="true">+243</span>
            <input
              id="retry-phone"
              className="input"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="81 234 5678"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value.slice(0, 20));
                setError("");
              }}
            />
          </div>
          {error && failReason !== "start" && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="btn" onClick={retry} disabled={busy || !phoneOk}>
            {busy ? "Envoi de la demande…" : `Payer ${price} $`}
          </button>
          {WHATSAPP && (
            <a className="paybox__help" href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(`Bonjour Qidram, j’ai un souci de paiement pour la commande ${order.number}.`)}`} target="_blank" rel="noreferrer">
              Besoin d’aide ? Écrivez-nous sur WhatsApp
            </a>
          )}
          <Trust />
        </div>
      </div>
    );
  }

  if (phase === "done" && order) {
    return (
      <div className="page">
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
      </div>
    );
  }

  const last = step === 3;

  const orderForm = (
        <form className="sheet__form" onSubmit={submit} noValidate>
          <header className="sheet__head">
            <button type="button" className="sheet__icon" onClick={() => go(step - 1)} aria-label="Étape précédente" data-off={step === 0} tabIndex={step === 0 ? -1 : 0}>
              <Icon name="back" />
            </button>
            <div className="sheet__progress">
              <p>
                Étape {step + 1} sur 4
              </p>
              <div className="sheet__bar" aria-hidden="true">
                {STEP_TITLES.map((t, i) => (
                  <span key={t} data-on={i <= step} />
                ))}
              </div>
            </div>
            <button type="button" className="sheet__icon" onClick={() => router.push("/")} aria-label="Retour à l’accueil">
              <Icon name="close" />
            </button>
          </header>

          <div className="sheet__body" ref={bodyRef}>
            <div key={step} className="sheet__step">
              <h2 id="sheet-title" ref={titleRef} tabIndex={-1}>
                {STEP_TITLES[step]}
              </h2>

              {step === 0 && (
                <>
                  <p className="sheet__help">Obligatoires, avec les visages bien visibles.</p>
                  <div className="prints">
                    <Print
                      label="Votre photo"
                      name="Votre prénom"
                      autoComplete="given-name"
                      file={photos.a}
                      value={a}
                      tried={tried}
                      onPick={(f) => pick("a", f)}
                      onName={(v) => {
                        setA(v);
                        setError("");
                      }}
                    />
                    <Print
                      label="Sa photo"
                      name="Son prénom"
                      autoComplete="off"
                      file={photos.b}
                      value={b}
                      tried={tried}
                      onPick={(f) => pick("b", f)}
                      onName={(v) => {
                        setB(v);
                        setError("");
                      }}
                    />
                  </div>
                </>
              )}

              {step === 1 && (
                <>
                  <label className="sheet__help" htmlFor="story">
                    Comment vous êtes-vous rencontrés&nbsp;? Écrivez comme vous parleriez à un ami.
                  </label>
                  <textarea
                    id="story"
                    className="textarea"
                    placeholder="C’était un dimanche, à Matonge…"
                    value={story}
                    onChange={(e) => {
                      setStory(e.target.value.slice(0, STORY_MAX));
                      setError("");
                    }}
                    aria-invalid={tried && storyLen < STORY_MIN}
                    aria-describedby="story-count"
                  />
                  <p id="story-count" className="counter" aria-live="polite">
                    {storyLen > 0 && storyLen < STORY_MIN && "Encore quelques mots…"}
                    {story.length > STORY_MAX - 300 && `${story.length} / ${STORY_MAX}`}
                  </p>
                </>
              )}

              {step === 2 && (
                <>
                  <p className="sheet__help">
                    {BASE_PRICE}&nbsp;$, puis {STEP_PRICE}&nbsp;$ par 30 secondes en plus.
                  </p>
                  {/* Tout a une hauteur fixe : rien ne bouge quand on appuie sur − ou +. */}
                  <div className="length">
                    <div className="length__set">
                      <button
                        type="button"
                        aria-label={`30 secondes de moins, ${STEP_PRICE} $ en moins`}
                        disabled={seconds <= MIN_SECONDS}
                        onClick={() => setSeconds((s) => Math.max(MIN_SECONDS, s - STEP_SECONDS))}
                      >
                        <Icon name="minus" />
                      </button>
                      <b aria-live="polite">{lengthLabel(seconds)}</b>
                      <button
                        type="button"
                        aria-label={`30 secondes de plus, ${STEP_PRICE} $ en plus`}
                        disabled={seconds >= MAX_SECONDS}
                        onClick={() => setSeconds((s) => Math.min(MAX_SECONDS, s + STEP_SECONDS))}
                      >
                        <Icon name="plus" />
                      </button>
                    </div>
                    <p className="length__moment" aria-live="polite">
                      <b>{MOMENTS[seconds].title}</b>
                      {MOMENTS[seconds].text}
                    </p>
                    <div className="length__price" aria-live="polite">
                      <p className="length__why">
                        <span className="length__label">Votre prix</span>
                        <span className="length__sum">
                          {seconds === MIN_SECONDS
                            ? "La première minute"
                            : `${BASE_PRICE}\u00a0$ + ${price - BASE_PRICE}\u00a0$ pour ${lengthLabel(seconds - MIN_SECONDS)} de plus`}
                        </span>
                      </p>
                      <b key={price}>{price}&nbsp;$</b>
                    </div>
                  </div>
                </>
              )}

              {step === 3 && (
                <>
                  <dl className="recap">
                    <div>
                      <dt>Vidéo de {a.trim() || "vous"} et {b.trim() || "l’autre"}</dt>
                      <dd>{lengthLabel(seconds)}</dd>
                    </div>
                    <div className="recap__total">
                      <dt>Total</dt>
                      <dd>{price}&nbsp;$</dd>
                    </div>
                  </dl>

                  <label className="sheet__label" htmlFor="phone">
                    Numéro mobile money
                  </label>
                  <p id="phone-help" className="sheet__help">
                    Vous validez le paiement sur ce téléphone.
                  </p>
                  <div className="phone-field">
                  <span className="phone-field__prefix" aria-hidden="true">+243</span>
                  <input
                    id="phone"
                    className="input"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    aria-describedby="phone-help"
                    placeholder="81 234 5678"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value.slice(0, 20));
                      setError("");
                    }}
                    aria-invalid={(tried || phone.length > 9) && !phoneOk}
                  />
                  </div>
                  {(tried || phone.length > 9) && !phoneOk && <p className="field-error">Ce numéro semble incomplet.</p>}

                  <div className="agree">
                    <label className="check">
                      <input type="checkbox" checked={accepted} onChange={(e) => {
                        setAccepted(e.target.checked);
                        setError("");
                      }} />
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
                  <Trust />
                </>
              )}
            </div>
          </div>

          <footer className="sheet__foot">
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="btn" disabled={busy}>
              {last ? (busy ? "Envoi en cours…" : `Payer ${price} $`) : "Continuer"}
              {!last && <Icon name="next" />}
            </button>
          </footer>
        </form>
  );

  // Page /commander : le formulaire seul, en pleine page.
  if (page) {
    return (
      <div className="home page page--order">
        {brand}
        <section className="sheet sheet--page" aria-labelledby="sheet-title">
          {orderForm}
        </section>
      </div>
    );
  }

  return (
    <div className="home">
      {/* Sur téléphone, un seul bouton : il reste en bas de l'écran pendant toute la lecture. */}
      <div className="read">
      <header className="hero">
        <div className="wrap">
          {brand}
          <div className="hero__grid">
            <div className="hero__text">
              <h1>
                Votre histoire d’<em>amour</em>, en&nbsp;vidéo
              </h1>
              <p className="hero__lead">Le cadeau qu’on ne trouve dans aucune boutique&nbsp;: le film de votre rencontre.</p>
            </div>
            <div className="hero__art">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                className="hero__photo"
                src="/couple-720.webp"
                srcSet="/couple-720.webp 720w, /couple-1200.webp 1200w"
                sizes="(min-width: 56rem) 28rem, 16rem"
                width={720}
                height={792}
                fetchPriority="high"
                alt="Un couple en pagne rit et danse pendant une fête dans une cour"
              />
              {bouquets}
            </div>
            <Link href="/commander" className="cta hero__cta">
              Commander ma vidéo
              <Icon name="next" />
            </Link>
          </div>
        </div>
      </header>

        <section className="how" aria-labelledby="how-title">
          <div className="wrap">
            <h2 id="how-title">Comment ça marche</h2>
            <ol>
              {HOW.map((h, n) => (
                <li key={h.title}>
                  <HowIcon name={h.icon} />
                  <div>
                    <h3>
                      {n + 1}. {h.title}
                    </h3>
                    <p>{h.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <Showcase />

        {know}

        <section className="closing">
          <div className="wrap">
            <h2>Faites-lui revivre le jour où tout a commencé.</h2>
          </div>
        </section>
        <div className="bar">
          <Link href="/commander" className="cta">
            Commander ma vidéo
            <Icon name="next" />
          </Link>
        </div>
      </div>

      <footer className="foot">
        {WA_LINK && (
          <a href={WA_LINK} target="_blank" rel="noopener noreferrer" className="wa-link">
            <WhatsAppIcon />
            Une question&nbsp;? Écrivez-nous
          </a>
        )}
        <p>{BRAND}</p>
      </footer>

    </div>
  );
}

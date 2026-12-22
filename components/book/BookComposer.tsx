"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { AGE_GRID, AGE_MAX, AGE_MIN, LOVES_IDEAS, THEMES, worldLabel } from "@/lib/book/config";
import type { ThemeId } from "@/lib/book/types";
import { BRAND, WHATSAPP } from "@/lib/config";
import BookVolume from "./BookVolume";
import SceneArt from "./SceneArt";
import { BrandMark } from "./Topbar";

type Gender = "fille" | "garcon";
type Phase = "form" | "paying" | "failed";
type FailReason = "cancelled" | "declined" | "mismatch" | "expired" | "start";
type Step = "gender" | "age" | "name" | "mode" | "world" | "custom" | "photo" | "parent" | "parentPhoto" | "detail" | "message" | "pay";

/** Qui peut entrer dans l'histoire avec l'enfant. */
const ROLES = ["Maman", "Papa", "Mamie", "Papi", "Tata", "Tonton"] as const;

/** Où en est le parent, pour la barre de progression. */
const PROGRESS: Record<Step, number> = {
  gender: 8,
  age: 18,
  name: 30,
  mode: 42,
  world: 52,
  custom: 58,
  photo: 64,
  parent: 70,
  parentPhoto: 74,
  detail: 80,
  message: 88,
  pay: 97,
};

const PAY_WINDOW = 4 * 60 * 1000;
const AGES = Array.from({ length: AGE_GRID }, (_, i) => AGE_MIN + i);

const CONDITIONS = [
  "Le livre est écrit et illustré avec l’aide de l’intelligence artificielle : le héros ressemble à votre enfant, sans être une photo.",
  "Vous êtes le parent ou avez son accord pour utiliser cette photo.",
  "La photo sert seulement à dessiner le héros, puis elle est supprimée.",
  "Si le livre ne peut pas être créé, vous êtes remboursé.",
];

async function shrink(file: File): Promise<File> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.86));
    if (blob) return new File([blob], "photo.jpg", { type: "image/jpeg" });
  } catch {
    /* format non lu */
  }
  if (file.size > 2 * 1024 * 1024) throw new Error("Cette photo est trop lourde. Choisissez-en une autre.");
  return file;
}

const displayPhone = (p: string) => {
  const d = p.replace(/\D/g, "").replace(/^243/, "").replace(/^0/, "");
  return `+243 ${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5)}`.trim();
};

/** « d’Ayma » ou « de Grace ». */
const de = (name: string) => (/^[aeiouyéèêàâîïôûh]/i.test(name) ? `d’${name}` : `de ${name}`);

export default function BookComposer({ price, parentPrice, test = false }: { price: number; parentPrice: number; test?: boolean }) {
  const router = useRouter();
  const [hist, setHist] = useState<Step[]>(["gender"]);
  const step = hist[hist.length - 1];
  const [gender, setGender] = useState<Gender>();
  const [age, setAge] = useState<number>();
  const [otherAge, setOtherAge] = useState(false);
  const [ageText, setAgeText] = useState("");
  const [name, setName] = useState("");
  const [theme, setTheme] = useState<ThemeId>();
  const [world, setWorld] = useState("");
  const [photo, setPhoto] = useState<File>();
  const [withParent, setWithParent] = useState<boolean>();
  const [parentRole, setParentRole] = useState<string>();
  const [parentPhoto, setParentPhoto] = useState<File>();
  const [loves, setLoves] = useState("");
  const [dedication, setDedication] = useState("");
  const [from, setFrom] = useState("");
  const [phone, setPhone] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<Phase>("form");
  const [order, setOrder] = useState<{ id: string; number: string; mock?: boolean }>();
  const [failReason, setFailReason] = useState<FailReason | null>(null);
  const [waitStart, setWaitStart] = useState(0);
  const [now, setNow] = useState(0);
  const headRef = useRef<HTMLHeadingElement>(null);

  const child = name.trim().replace(/(^|[\s-])(\p{Ll})/gu, (_m, a: string, b: string) => a + b.toUpperCase());
  const girl = gender !== "garcon";
  const she = girl ? "elle" : "il";
  const photoUrl = useMemo(() => (photo ? URL.createObjectURL(photo) : ""), [photo]);
  useEffect(() => () => (photoUrl ? URL.revokeObjectURL(photoUrl) : undefined), [photoUrl]);
  const parentUrl = useMemo(() => (parentPhoto ? URL.createObjectURL(parentPhoto) : ""), [parentPhoto]);
  useEffect(() => () => (parentUrl ? URL.revokeObjectURL(parentUrl) : undefined), [parentUrl]);
  // Le total affiché ; le serveur recalcule toujours le vrai prix de son côté.
  const BOOK_PRICE = Math.round((price + (withParent ? parentPrice : 0)) * 100) / 100;

  const digits = phone.replace(/\D/g, "").replace(/^243/, "").replace(/^0/, "");
  const phoneOk = digits.length === 9;

  useEffect(() => {
    window.scrollTo({ top: 0 });
    // Sur un écran à écrire, le curseur reste dans le champ ; sinon on annonce la question.
    const el = document.activeElement;
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) headRef.current?.focus({ preventScroll: true });
  }, [step]);

  function go(next: Step) {
    setError("");
    setHist((h) => [...h, next]);
  }
  function back() {
    setError("");
    setHist((h) => (h.length > 1 ? h.slice(0, -1) : h));
  }
  /** Le choix s'allume un court instant, puis on passe à la suite. */
  function choose(fn: () => void, next: Step) {
    fn();
    setTimeout(() => go(next), 220);
  }

  async function pick(f: File, set: (f: File) => void = setPhoto) {
    setError("");
    try {
      set(await shrink(f));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Photo illisible.");
    }
  }

  async function pay() {
    if (!phoneOk) return setError("Entrez un numéro mobile money à 9 chiffres.");
    if (!accepted) return setError("Cochez l’accord sur les conditions.");
    setBusy(true);
    setError("");
    try {
      const fd = new FormData();
      fd.set("child", child);
      fd.set("gender", gender!);
      fd.set("age", String(age));
      fd.set("loves", loves.trim());
      fd.set("theme", theme!);
      if (theme === "custom") fd.set("world", world.trim());
      fd.set("dedication", dedication.trim());
      fd.set("from", from.trim());
      fd.set("phone", phone);
      fd.set("accepted", "oui");
      fd.set("photo", photo!);
      if (withParent && parentRole && parentPhoto) {
        fd.set("parentRole", parentRole);
        fd.set("parentPhoto", parentPhoto);
      }
      const res = await fetch("/api/livre", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) return setError(json.error ?? "L’envoi a échoué. Réessayez.");
      setOrder({ id: json.id, number: json.number, mock: json.mock });
      if (json.free) {
        // Mode test (admin) : pas de paiement, le livre part directement en fabrication.
        try {
          localStorage.setItem("melostudio_last_order", JSON.stringify({ id: json.id, number: json.number, names: { a: child, b: "" } }));
        } catch {
          /* stockage indisponible */
        }
        router.push(`/suivi/${json.id}`);
        return;
      }
      if (json.paymentStarted) {
        setWaitStart(Date.now());
        setPhase("paying");
      } else {
        setError(json.error ?? "Le paiement n’a pas pu démarrer.");
        setFailReason("start");
        setPhase("failed");
      }
    } catch {
      setError("Pas de connexion. Vos réponses sont toujours là : réessayez.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (phase !== "paying" || !order) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const startedAt = Date.now();
    const tick = async () => {
      try {
        const res = await fetch(`/api/orders/${order.id}`, { cache: "no-store" });
        const json = await res.json();
        if (stop) return;
        if (["paid", "in_production", "delivered"].includes(json.status)) {
          try {
            localStorage.setItem("melostudio_last_order", JSON.stringify({ id: order.id, number: order.number, names: { a: child, b: "" } }));
          } catch {
            /* stockage indisponible */
          }
          router.push(`/suivi/${order.id}`);
          return;
        }
        if (json.status === "failed") {
          setFailReason(json.failReason ?? "declined");
          setPhase("failed");
          return;
        }
      } catch {
        /* réseau instable */
      }
      if (Date.now() - startedAt > PAY_WINDOW) {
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
  }, [phase, order, child, router]);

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
      if (!res.ok) return setError(json.error ?? "Impossible de relancer le paiement.");
      setFailReason(null);
      setWaitStart(Date.now());
      setPhase("paying");
    } catch {
      setError("Pas de connexion. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  const bar = (
    <header className="cz__bar">
      <Link href="/livre" className="cz__brand">
        <BrandMark />
        {BRAND}
      </Link>
      {phase === "form" && hist.length > 1 && (
        <button type="button" className="cz__back" onClick={back}>
          <span aria-hidden="true">←</span> Retour
        </button>
      )}
    </header>
  );

  if (phase === "paying" && order) {
    const left = Math.max(0, PAY_WINDOW - ((now || waitStart) - waitStart));
    const mm = Math.floor(left / 60000);
    const ss = String(Math.floor((left % 60000) / 1000)).padStart(2, "0");
    return (
      <div className="cz">
        {bar}
        <main className="cz__step" role="status" aria-live="polite">
          <h1 className="cz__q">Validez sur votre téléphone</h1>
          <p className="cz__sub">
            Entrez votre code secret sur le <b>{displayPhone(phone)}</b> pour payer <b>{BOOK_PRICE}&nbsp;$</b>.
          </p>
          <div className="cz__wait">
            <span className="cz__pulse" aria-hidden="true" />
            En attente… <span className="cz__time">{mm}:{ss}</span>
          </div>
          {order.mock && <p className="cz__note">Mode démonstration : aucun argent n’est demandé.</p>}
          <button
            type="button"
            className="cz__link"
            onClick={() => {
              setFailReason(null);
              setPhase("failed");
            }}
          >
            Rien reçu ? Changer de numéro
          </button>
          <p className="cz__note">Commande {order.number}</p>
        </main>
      </div>
    );
  }

  if (phase === "failed" && order) {
    const copy: Record<FailReason, [string, string]> = {
      cancelled: ["Paiement annulé", "Aucun argent n’a été retiré. Vous pouvez réessayer."],
      declined: ["Paiement refusé", "Vérifiez votre solde en dollars et votre code secret, puis réessayez."],
      expired: ["Pas de réponse", "Si vous avez validé, la commande se mettra à jour toute seule. Sinon, réessayez."],
      mismatch: ["Paiement incomplet", "Le montant reçu ne correspond pas. Écrivez-nous avec votre numéro de commande."],
      start: ["Le paiement n’a pas démarré", error || "Vérifiez le numéro et réessayez."],
    };
    const [title, text] = failReason ? copy[failReason] : ["Changer de numéro", "Entrez le numéro qui va payer, nous renvoyons la demande."];
    return (
      <div className="cz">
        {bar}
        <main className="cz__step">
          <h1 className="cz__q">{title}</h1>
          <p className="cz__sub">{text}</p>
          <div className="cz__phone">
            <span aria-hidden="true">+243</span>
            <input type="tel" inputMode="tel" autoComplete="tel" placeholder="81 234 5678" aria-label="Numéro mobile money" value={phone} onChange={(e) => setPhone(e.target.value.slice(0, 20))} />
          </div>
          {error && failReason !== "start" && (
            <p className="cz__error" role="alert">
              {error}
            </p>
          )}
          <button className="cz__go cz__go--top" onClick={retry} disabled={busy || !phoneOk}>
            {busy ? "Envoi de la demande…" : `Payer ${BOOK_PRICE} $`}
          </button>
          {WHATSAPP && (
            <a className="cz__link" href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(`Bonjour Qidram, j’ai un souci de paiement pour la commande ${order.number}.`)}`} target="_blank" rel="noreferrer">
              Besoin d’aide ? WhatsApp
            </a>
          )}
          <p className="cz__note">Commande {order.number}</p>
        </main>
      </div>
    );
  }

  const moods: Record<Step, string> = {
    gender: "C’est parti",
    age: "C’est parti",
    name: "L’histoire commence…",
    mode: `L’histoire ${de(child || "votre enfant")} commence…`,
    world: `L’histoire ${de(child || "votre enfant")} prend forme…`,
    custom: `L’histoire ${de(child || "votre enfant")} prend forme…`,
    photo: "Encore une petite touche…",
    parent: "Encore une petite touche…",
    parentPhoto: "Encore une petite touche…",
    detail: "Presque fini…",
    message: "La dernière page…",
    pay: "Tout est prêt",
  };

  const Title = ({ children }: { children: React.ReactNode }) => (
    <h1 ref={headRef} tabIndex={-1} className="cz__q">
      {children}
    </h1>
  );

  return (
    <div className="cz">
      {bar}
      <div className="cz__progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={PROGRESS[step]} aria-label="Avancement">
        <span style={{ width: `${PROGRESS[step]}%` }} />
      </div>
      <p className="cz__mood">{moods[step]}</p>

      <main key={step} className="cz__step">
        {step === "gender" && (
          <>
            <Title>Pour qui écrit-on ce livre&nbsp;?</Title>
            <p className="cz__sub">Un seul choix, et l’histoire commence.</p>
            <div className="cz__pair">
              {(["fille", "garcon"] as const).map((g) => (
                <button key={g} type="button" className="cz__choice" aria-pressed={gender === g} onClick={() => choose(() => setGender(g), "age")}>
                  <b>{g === "fille" ? "Une fille" : "Un garçon"}</b>
                  <span>{g === "fille" ? "Elle sera l’héroïne." : "Il sera le héros."}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {step === "age" && (
          <>
            <Title>Quel âge a-t-{she}&nbsp;?</Title>
            <p className="cz__sub">Les mots, le ton et l’aventure s’adaptent à son âge.</p>
            <div className="cz__ages">
              {AGES.map((a) => (
                <button
                  key={a}
                  type="button"
                  className="cz__age"
                  aria-pressed={!otherAge && age === a}
                  onClick={() =>
                    choose(() => {
                      setOtherAge(false);
                      setAge(a);
                    }, "name")
                  }
                >
                  <b>{a}</b>
                  <span>{a === 1 ? "an" : "ans"}</span>
                </button>
              ))}
              <button
                type="button"
                className="cz__age cz__age--other"
                aria-pressed={otherAge}
                aria-expanded={otherAge}
                onClick={() => {
                  setOtherAge(true);
                  setAgeText(age && age > AGE_GRID ? String(age) : "");
                }}
              >
                <b>+</b>
                <span>Autre âge</span>
              </button>
            </div>
            {otherAge && (
              <form
                className="cz__inline"
                onSubmit={(e) => {
                  e.preventDefault();
                  const n = Number.parseInt(ageText, 10);
                  if (!Number.isInteger(n) || n < AGE_MIN || n > AGE_MAX) return setError(`Indiquez un âge entre ${AGE_MIN} et ${AGE_MAX} ans.`);
                  setAge(n);
                  go("name");
                }}
              >
                <input type="number" inputMode="numeric" min={AGE_MIN} max={AGE_MAX} value={ageText} onChange={(e) => setAgeText(e.target.value.slice(0, 2))} placeholder="Âge" aria-label="Âge de l’enfant" autoFocus />
                <span>ans</span>
                <button className="cz__go cz__go--small" disabled={!ageText}>
                  Valider
                </button>
              </form>
            )}
            {error && <p className="cz__error" role="alert">{error}</p>}
          </>
        )}

        {step === "name" && (
          <form
            className="cz__form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!child) return setError("Écrivez son prénom.");
              go("mode");
            }}
          >
            <Title>Comment s’appelle {girl ? "notre héroïne" : "notre héros"}&nbsp;?</Title>
            <p className="cz__sub">Dès maintenant, toute l’histoire devient la sienne.</p>
            <input className="cz__big" value={name} onChange={(e) => setName(e.target.value.slice(0, 30))} placeholder="Son prénom" aria-label="Prénom de l’enfant" autoComplete="off" autoCapitalize="words" spellCheck={false} enterKeyHint="next" autoFocus />
            {error && <p className="cz__error" role="alert">{error}</p>}
            <button className="cz__go" disabled={!child}>
              Continuer <span aria-hidden="true">→</span>
            </button>
          </form>
        )}

        {step === "mode" && (
          <>
            <Title>Comment imagine-t-on l’histoire {de(child)}&nbsp;?</Title>
            <p className="cz__sub">Laissez-nous faire, ou choisissez son univers.</p>
            <div className="cz__pair">
              <button type="button" className="cz__choice" aria-pressed={theme === "surprise"} onClick={() => choose(() => setTheme("surprise"), "photo")}>
                <i className="cz__mark" aria-hidden="true">✦</i>
                <b>Surprenez-moi</b>
                <span>Nous imaginons toute l’aventure pour {child}.</span>
              </button>
              <button type="button" className="cz__choice" aria-pressed={!!theme && theme !== "surprise"} onClick={() => go("world")}>
                <i className="cz__mark" aria-hidden="true">◐</i>
                <b>Je choisis l’univers</b>
                <span>Parmi nos mondes, ou votre propre idée.</span>
              </button>
            </div>
          </>
        )}

        {step === "world" && (
          <>
            <Title>Dans quel monde vivra {child}&nbsp;?</Title>
            <p className="cz__sub">Choisissez celui qui lui fera briller les yeux.</p>
            <div className="cz__worlds">
              {THEMES.map((t) => (
                <button key={t.id} type="button" className="cz__world" aria-pressed={theme === t.id} onClick={() => choose(() => setTheme(t.id), "photo")}>
                  <SceneArt theme={t.id} className="cz__world-art" />
                  <span>{t.title}</span>
                </button>
              ))}
              <button type="button" className="cz__world" aria-pressed={theme === "custom"} onClick={() => choose(() => setTheme("custom"), "custom")}>
                <SceneArt theme="custom" className="cz__world-art" />
                <span>Mon idée à moi</span>
              </button>
            </div>
          </>
        )}

        {step === "custom" && (
          <form
            className="cz__form"
            onSubmit={(e) => {
              e.preventDefault();
              if (world.trim().length < 3) return setError("Décrivez son univers en quelques mots.");
              go("photo");
            }}
          >
            <Title>Racontez-nous l’univers {de(child)}</Title>
            <p className="cz__sub">Un mot suffit. Si vous avez une idée précise, écrivez-la.</p>
            <textarea className="cz__text" value={world} onChange={(e) => setWorld(e.target.value.slice(0, 200))} placeholder="Les pirates du lac Kivu, une école de licornes, la ville en bonbons…" aria-label="L’univers imaginé" rows={3} autoFocus />
            {error && <p className="cz__error" role="alert">{error}</p>}
            <button className="cz__go" disabled={world.trim().length < 3}>
              Continuer <span aria-hidden="true">→</span>
            </button>
          </form>
        )}

        {step === "photo" && (
          <>
            <Title>Ajoutez une photo {de(child)}</Title>
            <p className="cz__sub">Une photo récente et nette, de face, avec de la lumière.</p>
            <div className="cz__safe">
              <span className="cz__safe-icon" aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                  <rect x="5" y="11" width="14" height="9" rx="2" stroke="currentColor" strokeWidth="1.8" />
                  <path d="M8 11V8a4 4 0 0 1 8 0v3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </span>
              <span>
                <b>Seuls nos dessinateurs la voient.</b>
                <small>Elle est effacée une fois le livre terminé.</small>
              </span>
            </div>
            <div className="cz__upload">
              <label className="cz__drop" data-has={!!photo}>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/heic,image/*"
                  className="sr-only"
                  aria-label={photo ? "Changer la photo" : "Choisir une photo"}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) pick(f);
                    e.target.value = "";
                  }}
                />
                {photo ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photoUrl} alt={`Photo de ${child}`} />
                    <span className="cz__drop-change">Changer</span>
                  </>
                ) : (
                  <>
                    <span className="cz__drop-icon" aria-hidden="true">
                      <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
                        <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="1.6" />
                        <path d="M9 14c.8 1 1.8 1.5 3 1.5s2.2-.5 3-1.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                        <circle cx="9.5" cy="10" r="1" fill="currentColor" />
                        <circle cx="14.5" cy="10" r="1" fill="currentColor" />
                      </svg>
                      <i>+</i>
                    </span>
                    <b>Choisir sa photo</b>
                    <small>JPG, PNG ou WEBP · depuis votre galerie</small>
                  </>
                )}
              </label>
              <figure className="cz__example">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/livre/exemple-photo.jpg" alt="Exemple : un enfant souriant, de face, bien éclairé" />
                <span className="cz__example-ok" aria-hidden="true">✓</span>
                <figcaption>
                  <b>Comme ceci, c’est parfait</b>
                  <small>Le visage bien visible, sans filtre, à la lumière du jour.</small>
                </figcaption>
              </figure>
            </div>
            {error && <p className="cz__error" role="alert">{error}</p>}
            <button type="button" className="cz__go cz__go--top" disabled={!photo} onClick={() => go("parent")}>
              {photo ? "Continuer" : "Ajoutez une photo pour continuer"} <span aria-hidden="true">→</span>
            </button>
          </>
        )}

        {step === "parent" && (
          <>
            <Title>Voulez-vous vivre l’aventure avec {child}&nbsp;?</Title>
            <p className="cz__sub">Vous pouvez apparaître dans l’histoire, dessiné{"("}e{")"} à ses côtés, pour un livre encore plus chaleureux.</p>
            <div className="cz__pair">
              <button
                type="button"
                className="cz__choice"
                aria-pressed={withParent === true}
                onClick={() => choose(() => setWithParent(true), "parentPhoto")}
              >
                <i className="cz__mark" aria-hidden="true">♥</i>
                <b>Oui, ajoutez-moi</b>
                <span>
                  Avec votre photo · <strong>+{parentPrice}&nbsp;$</strong>
                </span>
              </button>
              <button
                type="button"
                className="cz__choice"
                aria-pressed={withParent === false}
                onClick={() => choose(() => setWithParent(false), "detail")}
              >
                <i className="cz__mark" aria-hidden="true">✦</i>
                <b>Non, seulement {child}</b>
                <span>{girl ? "Elle" : "Il"} vit l’aventure en héros.</span>
              </button>
            </div>
          </>
        )}

        {step === "parentPhoto" && (
          <>
            <Title>Qui êtes-vous pour {child}&nbsp;?</Title>
            <p className="cz__sub">Puis ajoutez votre photo : nous vous dessinerons dans le même style que {girl ? "elle" : "lui"}.</p>
            <div className="cz__ideas" role="group" aria-label="Votre rôle">
              {ROLES.map((r) => (
                <button key={r} type="button" aria-pressed={parentRole === r} data-on={parentRole === r} onClick={() => setParentRole(r)}>
                  {r}
                </button>
              ))}
            </div>
            <div className="cz__upload">
              <label className="cz__drop" data-has={!!parentPhoto}>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/heic,image/*"
                  className="sr-only"
                  aria-label={parentPhoto ? "Changer votre photo" : "Choisir votre photo"}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) pick(f, setParentPhoto);
                    e.target.value = "";
                  }}
                />
                {parentPhoto ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={parentUrl} alt="Votre photo" />
                    <span className="cz__drop-change">Changer</span>
                  </>
                ) : (
                  <>
                    <span className="cz__drop-icon" aria-hidden="true">
                      <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
                        <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="1.6" />
                        <path d="M9 14c.8 1 1.8 1.5 3 1.5s2.2-.5 3-1.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                        <circle cx="9.5" cy="10" r="1" fill="currentColor" />
                        <circle cx="14.5" cy="10" r="1" fill="currentColor" />
                      </svg>
                      <i>+</i>
                    </span>
                    <b>Choisir votre photo</b>
                    <small>De face, bien éclairée · effacée après le livre</small>
                  </>
                )}
              </label>
            </div>
            {error && <p className="cz__error" role="alert">{error}</p>}
            <button type="button" className="cz__go" disabled={!parentRole || !parentPhoto} onClick={() => go("detail")}>
              {!parentRole ? "Choisissez votre rôle" : !parentPhoto ? "Ajoutez votre photo pour continuer" : "Continuer"} <span aria-hidden="true">→</span>
            </button>
            <button type="button" className="cz__link cz__skip" onClick={() => { setWithParent(false); go("detail"); }}>
              Finalement, seulement {child}
            </button>
          </>
        )}

        {step === "detail" && (
          <form
            className="cz__form"
            onSubmit={(e) => {
              e.preventDefault();
              go("message");
            }}
          >
            <Title>Une petite chose que {child} adore&nbsp;?</Title>
            <p className="cz__sub">Un doudou, un animal, un plat, une passion… Nous la glisserons dans l’histoire.</p>
            <input className="cz__big cz__big--left" value={loves} onChange={(e) => setLoves(e.target.value.slice(0, 160))} placeholder="Son doudou Lapinou, danser…" aria-label="Ce que l’enfant adore" autoComplete="off" autoFocus />
            <div className="cz__ideas">
              {LOVES_IDEAS.map((idea) => (
                <button key={idea} type="button" onClick={() => setLoves((l) => (l.trim() ? (l.includes(idea) ? l : `${l.trim()}, ${idea}`) : idea).slice(0, 160))}>
                  + {idea}
                </button>
              ))}
            </div>
            <button className="cz__go">
              {loves.trim() ? "Continuer" : "Passer cette étape"} <span aria-hidden="true">→</span>
            </button>
          </form>
        )}

        {step === "message" && (
          <form
            className="cz__form"
            onSubmit={(e) => {
              e.preventDefault();
              go("pay");
            }}
          >
            <Title>Un mot que {child} gardera pour toujours</Title>
            <p className="cz__sub">Écrivez-lui quelques mots. Ils seront sur la dernière page de son livre.</p>
            <textarea className="cz__text" value={dedication} onChange={(e) => setDedication(e.target.value.slice(0, 400))} placeholder={`Mon petit trésor, tu es la plus belle histoire de ma vie…`} aria-label="Le mot pour l’enfant" rows={4} autoFocus />
            <input className="cz__line" value={from} onChange={(e) => setFrom(e.target.value.slice(0, 60))} placeholder="Signé… (Maman, Papa et Mamie)" aria-label="Signature" autoComplete="off" />
            <button className="cz__go">
              {dedication.trim() ? "Continuer" : "Passer cette étape"} <span aria-hidden="true">→</span>
            </button>
          </form>
        )}

        {step === "pay" && (
          <form
            className="cz__form"
            onSubmit={(e) => {
              e.preventDefault();
              pay();
            }}
          >
            <div className="cz__ready">
              <BookVolume name={child} theme={theme ?? "surprise"} />
              <div className="cz__ready-side">
                <Title>Le livre {de(child)} est prêt à naître</Title>
                <p className="cz__sub">24 pages écrites et illustrées pour {girl ? "elle" : "lui"}, avec votre mot en dernière page.</p>
                <dl className="cz__recap">
                  <div>
                    <dt>Héros</dt>
                    <dd>
                      {child}, {age} {age === 1 ? "an" : "ans"}
                    </dd>
                  </div>
                  <div>
                    <dt>Univers</dt>
                    <dd>{worldLabel(theme ?? "surprise", world)}</dd>
                  </div>
                  {withParent && parentRole && (
                    <div>
                      <dt>Avec</dt>
                      <dd>
                        {parentRole} · +{parentPrice}&nbsp;$
                      </dd>
                    </div>
                  )}
                  <div className="cz__recap-total">
                    <dt>Total</dt>
                    <dd>{BOOK_PRICE}&nbsp;$</dd>
                  </div>
                </dl>
                <div className="cz__phone">
                  <span aria-hidden="true">+243</span>
                  <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="81 234 5678"
                    aria-label="Numéro mobile money"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value.slice(0, 20));
                      setError("");
                    }}
                  />
                </div>
                <label className="cz__agree">
                  <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
                  <span>
                    J’accepte les{" "}
                    <button type="button" className="cz__link" onClick={() => setShowTerms((v) => !v)}>
                      conditions
                    </button>
                  </span>
                </label>
                {showTerms && (
                  <ul className="cz__terms-list">
                    {CONDITIONS.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                )}
                {error && <p className="cz__error" role="alert">{error}</p>}
                <button className="cz__go" disabled={busy}>
                  {busy ? "Envoi en cours…" : test ? "Créer le livre (mode test)" : `Payer ${BOOK_PRICE} $`}
                </button>
                <p className="cz__note">{test ? "Mode test (admin) : aucun paiement, le livre part directement en fabrication." : "Paiement sécurisé par FlexPay · M-Pesa, Orange Money, Airtel Money"}</p>
              </div>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}

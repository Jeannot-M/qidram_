"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { BRAND, BASE_PRICE, CONDITIONS, DELIVERY, lengthLabel, MAX_SECONDS, MIN_SECONDS, MOMENTS, priceFor, STEP_PRICE, STEP_SECONDS, DOSSIER_MAX, VIDEO_FORMATS, WHATSAPP, type VideoFormat } from "@/lib/config";
import { BrandMark } from "../book/Topbar";
import { Icon } from "./icons";
import { OCCASIONS, read, RENDERS, shown, storyFor, STYLES, type Ctx, type Question } from "./occasions";

type Phase = "form" | "paying" | "failed";
type FailReason = "cancelled" | "declined" | "mismatch" | "expired" | "start";
/** Les étapes fixes, et une étape « q:<id> » par question de l’occasion choisie. */
type Step = "names" | "photos" | "ages" | "occasion" | `q:${string}` | "render" | "style" | "format" | "length" | "pay";

const PAY_WINDOW = 4 * 60 * 1000;
/** Lit la photo (même un format de téléphone que le navigateur sait ouvrir), la réduit à 1400 px et la renvoie en JPEG. */
async function decode(file: File): Promise<
  CanvasImageSource & {
    width: number;
    height: number;
  }
> {
  try {
    return await createImageBitmap(file);
  } catch {
    // Certains navigateurs ouvrent la photo dans une image même quand createImageBitmap refuse (HEIC sur iPhone…).
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return Object.assign(img, {
        width: img.naturalWidth,
        height: img.naturalHeight,
      });
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

async function shrink(file: File): Promise<File> {
  let pic: Awaited<ReturnType<typeof decode>>;
  try {
    pic = await decode(file);
  } catch {
    throw new Error("Cette photo ne s’ouvre pas sur cet appareil. Choisissez une photo JPG ou PNG, ou faites une capture d’écran de la photo.");
  }
  // Trop petite, le visage ne peut pas être reproduit fidèlement.
  if (Math.min(pic.width, pic.height) < 480) throw new Error("Cette photo est trop petite pour bien reproduire le visage. Choisissez la photo d’origine, pas une miniature ou une capture de WhatsApp.");
  const scale = Math.min(1, 1400 / Math.max(pic.width, pic.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(pic.width * scale);
  canvas.height = Math.round(pic.height * scale);
  canvas.getContext("2d")!.drawImage(pic, 0, 0, canvas.width, canvas.height);
  const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.86));
  if (!blob) throw new Error("Cette photo n’a pas pu être préparée. Choisissez-en une autre.");
  return new File([blob], "photo.jpg", {
    type: "image/jpeg",
  });
}

const displayPhone = (p: string) => {
  const d = p.replace(/\D/g, "").replace(/^243/, "").replace(/^0/, "");
  return `+243 ${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5)}`.trim();
};
const cap = (s: string) => s.trim().replace(/(^|[\s-])(\p{Ll})/gu, (_m, a: string, b: string) => a + b.toUpperCase());

function useObjectUrl(file?: File) {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : ""), [file]);
  useEffect(() => () => (url ? URL.revokeObjectURL(url) : undefined), [url]);
  return url;
}

/** Les dimensions de la vidéo livrée, en pixels. */
const DIMS: Record<VideoFormat, string> = {
  "16:9": "1920 × 1080",
  "9:16": "1080 × 1920",
  "1:1": "1080 × 1080",
};

/** L’heure actuelle, lue seulement dans les gestionnaires et les effets. */
const clock = () => Date.now();

/** Ajoute une idée touchée au texte, sans la répéter. */
const addTo = (v: string, idea: string) => (v.trim() ? (v.includes(idea) ? v : `${v.trim()} ${idea}`) : `${idea}, `).slice(0, 2000);

const SAVE_KEY = "qidram-commande-video";
/** Ce que la page garde dans le navigateur pour reprendre après une actualisation. */
type Saved = {
  id: string;
  hist: Step[];
  nameA: string;
  nameB: string;
  occasionId?: string;
  ans: Record<string, string>;
  format?: VideoFormat;
  seconds?: number;
  photoA?: string;
  photoB?: string;
};
const newDraftId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (x) => x.toString(16).padStart(2, "0")).join("");
const toDataUrl = (f: File) =>
  new Promise<string>((ok, ko) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => ko(r.error);
    r.readAsDataURL(f);
  });
const fromDataUrl = async (url: string) =>
  new File([await (await fetch(url)).blob()], "photo.jpg", {
    type: "image/jpeg",
  });

/** Le petit écran qui montre la forme du film choisi. */
function Frame({ format, small = false }: { format: VideoFormat; small?: boolean }) {
  const [w, h] = format.split(":").map(Number);
  return (
    <span
      className="wz__frame"
      data-small={small}
      style={{
        aspectRatio: `${w} / ${h}`,
      }}
      aria-hidden="true"
    />
  );
}

export default function WeddingComposer({ test = false }: { test?: boolean }) {
  const router = useRouter();
  const [hist, setHist] = useState<Step[]>(["names"]);
  const [draftId, setDraftId] = useState("");
  const [restored, setRestored] = useState(false);
  const step = hist[hist.length - 1];
  const [nameA, setNameA] = useState("");
  const [nameB, setNameB] = useState("");
  const [photoA, setPhotoA] = useState<File>();
  const [photoB, setPhotoB] = useState<File>();
  const [occasionId, setOccasionId] = useState<string>();
  const [ans, setAns] = useState<Record<string, string>>({});
  const [format, setFormat] = useState<VideoFormat>();
  const [seconds, setSeconds] = useState<number>();
  const [phone, setPhone] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<Phase>("form");
  const [order, setOrder] = useState<{
    id: string;
    number: string;
    mock?: boolean;
  }>();
  const [failReason, setFailReason] = useState<FailReason | null>(null);
  const [waitStart, setWaitStart] = useState(0);
  const [now, setNow] = useState(0);
  const headRef = useRef<HTMLHeadingElement>(null);

  const a = cap(nameA);
  const b = cap(nameB);
  const urlA = useObjectUrl(photoA);
  const urlB = useObjectUrl(photoB);
  const ctx: Ctx = {
    a: a || "vous",
    b: b || "l’autre",
    ans,
  };
  const occasion = OCCASIONS.find((o) => o.id === occasionId);
  const questions = shown(occasion, ctx);
  const story = storyFor(occasion, ctx).slice(0, DOSSIER_MAX);
  const setAnswer = (id: string, v: string) =>
    setAns((x) => ({
      ...x,
      [id]: v,
    }));
  /** L'étape qui suit une question : la question suivante, ou le format. */
  // La suite dépend de la réponse qu'on vient de donner (ex. « demande » ou « pardon ») : on la prend en compte.
  const after = (id: string, value?: string): Step => {
    const list =
      value === undefined
        ? questions
        : shown(occasion, {
            ...ctx,
            ans: {
              ...ans,
              [id]: value,
            },
          });
    const i = list.findIndex((q) => q.id === id);
    return i >= 0 && i < list.length - 1 ? `q:${list[i + 1].id}` : "render";
  };
  const qIndex = step.startsWith("q:") ? questions.findIndex((q) => `q:${q.id}` === step) : -1;
  const progress =
    step === "names" ? 8 : step === "photos" ? 16 : step === "ages" ? 22 : step === "occasion" ? 28 : step === "render" ? 77 : step === "style" ? 81 : step === "format" ? 86 : step === "length" ? 92 : step === "pay" ? 97 : 30 + Math.round(((qIndex + 1) / Math.max(1, questions.length)) * 46);
  /** La durée affichée sur le curseur : 2 minutes tant que le client n’a rien touché. */
  const len = seconds ?? 120;
  const price = seconds ? priceFor(seconds) : 0;
  const digits = phone.replace(/\D/g, "").replace(/^243/, "").replace(/^0/, "");
  const phoneOk = digits.length === 9;

  useEffect(() => {
    window.scrollTo({
      top: 0,
    });
    const el = document.activeElement;
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement))
      headRef.current?.focus({
        preventScroll: true,
      });
  }, [step]);

  // Au chargement : on reprend la commande en cours, à l'étape écrite dans l'adresse.
  useEffect(() => {
    let saved: Saved | undefined;
    try {
      saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? "null") ?? undefined;
    } catch {
      saved = undefined;
    }
    const wanted = new URLSearchParams(location.search).get("etape");
    (async () => {
      if (saved?.hist?.length) {
        const at = wanted ? saved.hist.lastIndexOf(wanted as Step) : -1;
        setHist(at >= 0 ? saved.hist.slice(0, at + 1) : saved.hist);
        setNameA(saved.nameA ?? "");
        setNameB(saved.nameB ?? "");
        setOccasionId(saved.occasionId);
        setAns(saved.ans ?? {});
        setFormat(saved.format);
        setSeconds(saved.seconds);
        if (saved.photoA) setPhotoA(await fromDataUrl(saved.photoA).catch(() => undefined));
        if (saved.photoB) setPhotoB(await fromDataUrl(saved.photoB).catch(() => undefined));
      }
      setDraftId(saved?.id || newDraftId());
      setRestored(true);
    })();
  }, []);

  // L'étape dans l'adresse : ?etape=photos, ?etape=q:meet… Une actualisation garde l'avancée.
  useEffect(() => {
    if (!restored) return;
    const url = new URL(location.href);
    if (url.searchParams.get("etape") !== step) {
      url.searchParams.set("etape", step);
      history.replaceState(null, "", url);
    }
  }, [step, restored]);

  // On garde les réponses (et les photos réduites) dans le navigateur.
  useEffect(() => {
    if (!restored || !draftId || phase !== "form") return;
    let gone = false;
    (async () => {
      const save: Saved = {
        id: draftId,
        hist,
        nameA,
        nameB,
        occasionId,
        ans,
        format,
        seconds,
      };
      try {
        if (photoA) save.photoA = await toDataUrl(photoA);
        if (photoB) save.photoB = await toDataUrl(photoB);
        if (!gone) localStorage.setItem(SAVE_KEY, JSON.stringify(save));
      } catch {
        // Navigateur plein ou privé : on garde au moins le texte.
        try {
          localStorage.setItem(
            SAVE_KEY,
            JSON.stringify({
              ...save,
              photoA: undefined,
              photoB: undefined,
            }),
          );
        } catch {}
      }
    })();
    return () => {
      gone = true;
    };
  }, [restored, draftId, phase, hist, nameA, nameB, occasionId, ans, format, seconds, photoA, photoB]);

  // L'admin voit où en est chaque commande commencée (sans photo ni histoire).
  useEffect(() => {
    if (!restored || !draftId || step === "names" || phase !== "form") return;
    const t = setTimeout(() => {
      fetch("/api/drafts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: draftId,
          step,
          progress,
          names: {
            a: nameA.trim(),
            b: nameB.trim(),
          },
          occasion: occasion?.label,
          style: ans.style,
          format,
          seconds,
        }),
        keepalive: true,
      }).catch(() => {});
    }, 600);
    return () => clearTimeout(t);
  }, [restored, draftId, step, phase, progress, nameA, nameB, occasion, ans.style, format, seconds]);

  function go(next: Step) {
    setError("");
    setHist((h) => [...h, next]);
  }
  function back() {
    setError("");
    setHist((h) => (h.length > 1 ? h.slice(0, -1) : h));
  }
  function choose(fn: () => void, next: Step) {
    fn();
    setTimeout(() => go(next), 220);
  }
  async function pick(f: File, set: (f: File) => void) {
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
      fd.set("a", a);
      fd.set("b", b);
      fd.set("story", story);
      fd.set("seconds", String(seconds));
      fd.set("format", format!);
      fd.set("render", RENDERS.find((x) => x.id === ans.render)?.engine ?? "animated");
      fd.set("phone", phone);
      fd.set("accepted", "oui");
      fd.set("draft", draftId);
      fd.set("age_a", ans.age_a ?? "");
      fd.set("age_b", ans.age_b ?? "");
      fd.set("met", ans.met ?? "");
      fd.set("photo_a", photoA!);
      fd.set("photo_b", photoB!);
      const res = await fetch("/api/orders", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) return setError(json.error ?? "L’envoi a échoué. Réessayez.");
      setOrder({
        id: json.id,
        number: json.number,
        mock: json.mock,
      });
      localStorage.removeItem(SAVE_KEY);
      // Mode test (admin) : pas de paiement, la vidéo part directement en préparation.
      if (json.free) {
        try {
          localStorage.setItem(
            "melostudio_last_order",
            JSON.stringify({
              id: json.id,
              number: json.number,
              names: {
                a,
                b,
              },
            }),
          );
        } catch {
          /* stockage indisponible */
        }
        router.push(`/suivi/${json.id}`);
        return;
      }
      if (json.paymentStarted) {
        setWaitStart(clock());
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

  // Attente de la validation sur le téléphone.
  useEffect(() => {
    if (phase !== "paying" || !order) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const startedAt = clock();
    const tick = async () => {
      try {
        const res = await fetch(`/api/orders/${order.id}`, {
          cache: "no-store",
        });
        const json = await res.json();
        if (stop) return;
        if (["paid", "in_production", "delivered"].includes(json.status)) {
          try {
            localStorage.setItem(
              "melostudio_last_order",
              JSON.stringify({
                id: order.id,
                number: order.number,
                names: {
                  a,
                  b,
                },
              }),
            );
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
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          phone,
        }),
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
      <Link href="/" className="cz__brand">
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
            Entrez votre code secret sur le <b>{displayPhone(phone)}</b> pour payer{" "}
            <b>
              {price}
              &nbsp;$
            </b>
            .
          </p>
          <div className="cz__wait">
            <span className="cz__pulse" aria-hidden="true" />
            En attente…{" "}
            <span className="cz__time">
              {mm}:{ss}
            </span>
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
            <input type="tel" inputMode="tel" autoComplete="off" placeholder="81 234 5678" aria-label="Numéro mobile money" value={phone} onChange={(e) => setPhone(e.target.value.slice(0, 20))} />
          </div>
          {error && failReason !== "start" && (
            <p className="cz__error" role="alert">
              {error}
            </p>
          )}
          <button className="cz__go cz__go--top" onClick={retry} disabled={busy || !phoneOk}>
            {busy ? "Envoi de la demande…" : `Payer ${price} $`}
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

  const couple = a && b ? `${a} & ${b}` : "vous deux";
  const mood =
    step === "names"
      ? "Votre film commence"
      : step === "photos"
        ? "Les visages de votre film"
        : step === "ages"
          ? "Votre histoire dans le temps"
          : step === "occasion"
            ? `Le film de ${couple}`
            : step.startsWith("q:")
              ? (occasion?.label ?? `L’histoire de ${couple}`)
              : step === "pay"
                ? "Tout est prêt"
                : "Presque fini…";

  /** Une question de l'occasion, à l'écran : un choix, un récit ou une phrase courte. */
  const ask = (q: Question) => {
    const v = ans[q.id] ?? "";
    const min = q.min ?? 0;
    const next = after(q.id);
    if (q.kind === "choice") {
      const opts = q.options?.(ctx) ?? [];
      const chosen = opts.find((o) => o.id === v);
      const otherKey = `${q.id}_other`;
      return (
        <>
          {title(read(q.title, ctx))}
          {q.sub && <p className="cz__sub">{read(q.sub, ctx)}</p>}
          <div className="wz__places" data-wide={q.id === "giver" || q.id === "intent"}>
            {opts.map((o) => (
              <button key={o.id} type="button" className="wz__place" data-icon={!!o.icon} aria-pressed={v === o.id} onClick={() => (o.other ? setAnswer(q.id, o.id) : choose(() => setAnswer(q.id, o.id), after(q.id, o.id)))}>
                {o.icon && (
                  <span className="wz__ico">
                    <Icon name={o.icon} size={20} />
                  </span>
                )}
                <span>{o.label}</span>
              </button>
            ))}
          </div>
          {chosen?.other && (
            <form
              autoComplete="off"
              className="wz__other"
              onSubmit={(e) => {
                e.preventDefault();
                if ((ans[otherKey] ?? "").trim().length < 1) return setError("Écrivez votre réponse en quelques mots.");
                go(next);
              }}
            >
              <input className="wz__input" autoComplete="off" value={ans[otherKey] ?? ""} onChange={(e) => setAnswer(otherKey, e.target.value.slice(0, 80))} placeholder="Écrivez ici…" aria-label={read(q.title, ctx)} autoFocus />
              {error && (
                <p className="cz__error" role="alert">
                  {error}
                </p>
              )}
              <button className="cz__go">
                Continuer <span aria-hidden="true">→</span>
              </button>
            </form>
          )}
        </>
      );
    }
    const long = q.kind === "text";
    const n = v.trim().length;
    return (
      <form
        autoComplete="off"
        className="cz__form"
        onSubmit={(e) => {
          e.preventDefault();
          if (n < min) return setError(long ? "Racontez encore un peu : ce sont les détails qui font le film." : "Écrivez quelques mots.");
          go(next);
        }}
      >
        {title(read(q.title, ctx))}
        {q.sub && <p className="cz__sub">{read(q.sub, ctx)}</p>}
        {q.ideas && (
          <div className="cz__ideas">
            {q.ideas.map((idea) => (
              <button
                key={idea}
                type="button"
                onClick={() =>
                  setAns((x) => ({
                    ...x,
                    [q.id]: addTo(x[q.id] ?? "", idea),
                  }))
                }
              >
                + {idea}
              </button>
            ))}
          </div>
        )}
        {long ? (
          <textarea className="wz__area" autoComplete="off" value={v} onChange={(e) => setAnswer(q.id, e.target.value.slice(0, 1200))} placeholder={read(q.placeholder, ctx)} aria-label={read(q.title, ctx)} rows={6} autoFocus />
        ) : (
          <input className="wz__input wz__input--big" autoComplete="off" value={v} onChange={(e) => setAnswer(q.id, e.target.value.slice(0, 160))} placeholder={read(q.placeholder, ctx)} aria-label={read(q.title, ctx)} autoFocus />
        )}
        {long && min > 0 && (
          <p className="wz__count" data-ok={n >= min}>
            {n < min ? `Encore ${min - n} caractères au moins` : "Parfait, ajoutez d’autres détails si vous voulez"}
          </p>
        )}
        {error && (
          <p className="cz__error" role="alert">
            {error}
          </p>
        )}
        <button className="cz__go">
          {min === 0 && !n ? "Passer cette question" : "Continuer"} <span aria-hidden="true">→</span>
        </button>
      </form>
    );
  };

  const title = (children: React.ReactNode) => (
    <h1 ref={headRef} tabIndex={-1} className="cz__q">
      {children}
    </h1>
  );

  /** Une carte photo : le cadre, puis le prénom dessous. */
  const card = (who: string, file: File | undefined, url: string, set: (f: File) => void) => (
    <div className="wz__card">
      <label className="cz__drop" data-has={!!file}>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/*"
          className="sr-only"
          aria-label={file ? `Changer la photo de ${who}` : `Choisir la photo de ${who}`}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) pick(f, set);
            e.target.value = "";
          }}
        />
        {file ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={`Photo de ${who}`} />
            <span className="cz__drop-change">Changer</span>
          </>
        ) : (
          <>
            <span className="cz__drop-icon" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="1.6" />
                <path d="M9 14c.8 1 1.8 1.5 3 1.5s2.2-.5 3-1.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                <circle cx="9.5" cy="10" r="1" fill="currentColor" />
                <circle cx="14.5" cy="10" r="1" fill="currentColor" />
              </svg>
              <i>+</i>
            </span>
            <small>Ajouter</small>
          </>
        )}
      </label>
      <b className="wz__who" data-ok={!!file}>
        {file && <span aria-hidden="true">✓ </span>}
        {who}
      </b>
    </div>
  );

  // Tant que la commande en cours n’est pas reprise, on n’affiche pas la première étape (pas de saut).
  if (!restored) return <div className="cz">{bar}</div>;

  return (
    <div className="cz">
      {bar}
      <div className="cz__progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-label="Avancement">
        <span
          style={{
            width: `${progress}%`,
          }}
        />
      </div>
      <p className="cz__mood">{mood}</p>

      <main key={step} className="cz__step">
        {step === "names" && (
          <form
            autoComplete="off"
            className="cz__form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!a || !b) return setError("Écrivez vos deux prénoms.");
              go("photos");
            }}
          >
            {title(<>Comment vous appelez-vous, tous les deux&nbsp;?</>)}
            <p className="cz__sub">Votre film raconte votre histoire d’amour, avec vos visages.</p>
            <div className="wz__names">
              <input className="cz__big" value={nameA} onChange={(e) => setNameA(e.target.value.slice(0, 40))} placeholder="Votre prénom" aria-label="Votre prénom" autoComplete="off" autoCapitalize="words" spellCheck={false} enterKeyHint="next" autoFocus />
              <span className="wz__amp" aria-hidden="true">
                &amp;
              </span>
              <input className="cz__big" value={nameB} onChange={(e) => setNameB(e.target.value.slice(0, 40))} placeholder="Son prénom" aria-label="Le prénom de la personne que vous aimez" autoComplete="off" autoCapitalize="words" spellCheck={false} enterKeyHint="next" />
            </div>
            {error && (
              <p className="cz__error" role="alert">
                {error}
              </p>
            )}
            <button className="cz__go" disabled={!a || !b}>
              Continuer <span aria-hidden="true">→</span>
            </button>
          </form>
        )}

        {step === "photos" && (
          <>
            {title(<>Vos deux photos</>)}
            <p className="cz__sub">Le visage du film vient de ces photos : choisissez pour chacun une photo où il est seul, de face, bien éclairé et net, sans lunettes, sans main devant le visage et sans filtre.</p>
            <div className="wz__pair">
              {card(a, photoA, urlA, setPhotoA)}
              <span className="wz__heart" aria-hidden="true">
                &amp;
              </span>
              {card(b, photoB, urlB, setPhotoB)}
            </div>
            {error && (
              <p className="cz__error" role="alert">
                {error}
              </p>
            )}
            <button type="button" className="cz__go" disabled={!photoA || !photoB} onClick={() => go("ages")}>
              {photoA && photoB ? "Continuer" : "Ajoutez vos deux photos"} <span aria-hidden="true">→</span>
            </button>
          </>
        )}

        {step === "ages" && (
          <form
            autoComplete="off"
            className="cz__form"
            onSubmit={(e) => {
              e.preventDefault();
              const ageA = Number(ans.age_a);
              const ageB = Number(ans.age_b);
              const met = Number(ans.met);
              const year = new Date().getFullYear();
              if (!(ageA >= 16 && ageA <= 99) || !(ageB >= 16 && ageB <= 99)) return setError("Écrivez vos deux âges, entre 16 et 99 ans.");
              if (!(met >= 1950 && met <= year)) return setError(`Écrivez l’année de votre rencontre, par exemple ${year - 5}.`);
              if (ageA - (year - met) < 3 || ageB - (year - met) < 3) return setError("Cette année ne colle pas avec vos âges. Vérifiez-la.");
              go("occasion");
            }}
          >
            {title(<>Votre âge, et votre rencontre</>)}
            <p className="cz__sub">Pour que vos visages aient le bon âge à chaque moment du film : plus jeunes le jour de la rencontre, comme aujourd’hui à la fin.</p>
            <div className="wz__ages">
              <label className="wz__age">
                <span>Âge de {a || "la première personne"}</span>
                <input className="wz__input" inputMode="numeric" value={ans.age_a ?? ""} onChange={(e) => setAnswer("age_a", e.target.value.replace(/\D/g, "").slice(0, 2))} placeholder="34" autoComplete="off" autoFocus />
              </label>
              <label className="wz__age">
                <span>Âge de {b || "la seconde personne"}</span>
                <input className="wz__input" inputMode="numeric" value={ans.age_b ?? ""} onChange={(e) => setAnswer("age_b", e.target.value.replace(/\D/g, "").slice(0, 2))} placeholder="31" autoComplete="off" />
              </label>
              <label className="wz__age wz__age--wide">
                <span>L’année où vous vous êtes rencontrés</span>
                <input className="wz__input" inputMode="numeric" value={ans.met ?? ""} onChange={(e) => setAnswer("met", e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="2015" autoComplete="off" />
              </label>
            </div>
            {error && (
              <p className="cz__error" role="alert">
                {error}
              </p>
            )}
            <button className="cz__go">
              Continuer <span aria-hidden="true">→</span>
            </button>
          </form>
        )}

        {step === "occasion" && (
          <>
            {title(<>Pour quelle occasion&nbsp;?</>)}
            <p className="cz__sub">Les questions suivantes s’adaptent à votre choix.</p>
            <div className="wz__occasions">
              {OCCASIONS.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  className="wz__occasion"
                  aria-pressed={occasionId === o.id}
                  onClick={() =>
                    choose(() => {
                      setOccasionId(o.id);
                    }, `q:${o.questions[0].id}`)
                  }
                >
                  <span className="wz__ico wz__ico--big">
                    <Icon name={o.icon} size={24} />
                  </span>
                  <span className="wz__occasion-text">
                    <b>{o.label}</b>
                    <small>{o.hint}</small>
                  </span>
                </button>
              ))}
            </div>
          </>
        )}

        {qIndex >= 0 && (
          <div key={step} className="wz__ask">
            {ask(questions[qIndex])}
          </div>
        )}

        {step === "render" && (
          <>
            {title(<>Comment voulez-vous vous voir à l’écran&nbsp;?</>)}
            <p className="cz__sub">Vos photos servent dans les deux cas. Ce choix décide de l’allure de tout le film.</p>
            <div className="wz__styles wz__styles--two">
              {RENDERS.map((x) => (
                <button key={x.id} type="button" className="wz__style" aria-pressed={ans.render === x.id} onClick={() => choose(() => setAnswer("render", x.id), "style")}>
                  <span className="wz__ico">
                    <Icon name={x.icon} size={22} />
                  </span>
                  <b>{x.label}</b>
                  <small>{x.note}</small>
                </button>
              ))}
            </div>
          </>
        )}

        {step === "style" && (
          <>
            {title(<>Quel style pour votre film&nbsp;?</>)}
            <p className="cz__sub">L’ambiance des images, de la lumière et de la musique.</p>
            <div className="wz__styles">
              {STYLES.map((x) => (
                <button key={x.id} type="button" className="wz__style wz__style--pic" aria-pressed={ans.style === x.id} onClick={() => choose(() => setAnswer("style", x.id), "format")}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- petite vignette fixe, déjà optimisée */}
                  <img className="wz__thumb" src={`/film/styles/${x.id}.webp`} alt="" width={480} height={320} loading="eager" decoding="async" />
                  <b>{x.label}</b>
                  <small>{x.note}</small>
                </button>
              ))}
            </div>
          </>
        )}

        {step === "format" && (
          <>
            {title(<>Quel format souhaitez-vous&nbsp;?</>)}
            <p className="cz__sub">Votre film sera filmé et livré dans ce format.</p>
            <div className="wz__formats">
              {(Object.keys(VIDEO_FORMATS) as VideoFormat[]).map((f) => (
                <button key={f} type="button" className="wz__format" aria-pressed={format === f} onClick={() => choose(() => setFormat(f), "length")}>
                  <span className="wz__format-box">
                    <Frame format={f} />
                  </span>
                  <b>{VIDEO_FORMATS[f].where}</b>
                  <small>{DIMS[f]}</small>
                </button>
              ))}
            </div>
          </>
        )}

        {step === "length" && (
          <>
            {title(<>Quelle durée pour votre film&nbsp;?</>)}
            <p className="cz__sub wz__price-rule">
              Une vidéo d’une minute coûte{" "}
              <b>
                {BASE_PRICE}
                &nbsp;$
              </b>
              . Chaque tranche de 30 secondes en plus ajoute{" "}
              <b>
                {STEP_PRICE}
                &nbsp;$
              </b>
              .
            </p>
            <div className="wz__dial">
              <div className="wz__dial-row">
                <button type="button" className="wz__dial-btn" aria-label="30 secondes de moins" disabled={len <= MIN_SECONDS} onClick={() => setSeconds(len - STEP_SECONDS)}>
                  −
                </button>
                <div className="wz__dial-read" aria-live="polite">
                  <output className="wz__dial-time">{lengthLabel(len)}</output>
                  <span className="wz__dial-cost">
                    {priceFor(len)}
                    &nbsp;$
                  </span>
                </div>
                <button type="button" className="wz__dial-btn" aria-label="30 secondes de plus" disabled={len >= MAX_SECONDS} onClick={() => setSeconds(len + STEP_SECONDS)}>
                  +
                </button>
              </div>
              <input
                type="range"
                className="wz__dial-range"
                min={MIN_SECONDS}
                max={MAX_SECONDS}
                step={STEP_SECONDS}
                value={len}
                onChange={(e) => setSeconds(Number(e.target.value))}
                aria-label="Durée du film"
                aria-valuetext={lengthLabel(len)}
                style={
                  {
                    "--fill": `${((len - MIN_SECONDS) / (MAX_SECONDS - MIN_SECONDS)) * 100}%`,
                  } as React.CSSProperties
                }
              />
              <div className="wz__dial-ends" aria-hidden="true">
                <span>{lengthLabel(MIN_SECONDS)}</span>
                <span>{lengthLabel(MAX_SECONDS)}</span>
              </div>
              <p className="wz__dial-what">
                <b>{MOMENTS[len]?.title}</b>
                <span>{MOMENTS[len]?.text}</span>
              </p>
            </div>
            <button
              type="button"
              className="cz__go"
              onClick={() => {
                setSeconds(len);
                go("pay");
              }}
            >
              Continuer <span aria-hidden="true">→</span>
            </button>
          </>
        )}

        {step === "pay" && format && seconds && (
          <form
            autoComplete="off"
            className="cz__form"
            onSubmit={(e) => {
              e.preventDefault();
              pay();
            }}
          >
            <div className="cz__ready">
              <div
                className="wz__poster"
                style={{
                  aspectRatio: format.replace(":", " / "),
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={urlA} alt="" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={urlB} alt="" />
                <span className="wz__poster-title">
                  {a} <i>&amp;</i> {b}
                </span>
              </div>
              <div className="cz__ready-side">
                {title(<>Le film de {couple} est prêt à commencer</>)}
                <p className="cz__sub">Votre histoire, racontée en dessin animé, livrée en {DELIVERY}.</p>
                <dl className="cz__recap">
                  {occasion && (
                    <div>
                      <dt>Occasion</dt>
                      <dd>{occasion.label}</dd>
                    </div>
                  )}
                  {RENDERS.find((x) => x.id === ans.render) && (
                    <div>
                      <dt>Rendu</dt>
                      <dd>{RENDERS.find((x) => x.id === ans.render)!.label}</dd>
                    </div>
                  )}
                  {STYLES.find((x) => x.id === ans.style) && (
                    <div>
                      <dt>Style</dt>
                      <dd>{STYLES.find((x) => x.id === ans.style)!.label}</dd>
                    </div>
                  )}
                  <div>
                    <dt>Format</dt>
                    <dd>
                      {VIDEO_FORMATS[format].where} · {format}
                    </dd>
                  </div>
                  <div>
                    <dt>Durée</dt>
                    <dd>{lengthLabel(seconds)}</dd>
                  </div>
                  <div className="wz__recap-detail">
                    <dt>Détail</dt>
                    <dd>
                      1 min = {BASE_PRICE}
                      &nbsp;$
                      {seconds > MIN_SECONDS && (
                        <>
                          {" "}
                          + {(seconds - MIN_SECONDS) / STEP_SECONDS} × 30 s = {price - BASE_PRICE}
                          &nbsp;$
                        </>
                      )}
                    </dd>
                  </div>
                  <div className="cz__recap-total">
                    <dt>Total</dt>
                    <dd>
                      {price}
                      &nbsp;$
                    </dd>
                  </div>
                </dl>
                <div className="cz__phone">
                  <span aria-hidden="true">+243</span>
                  <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="off"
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
                {error && (
                  <p className="cz__error" role="alert">
                    {error}
                  </p>
                )}
                <button className="cz__go" disabled={busy}>
                  {busy ? "Envoi en cours…" : test ? "Créer la vidéo (mode test)" : `Payer ${price} $`}
                </button>
                <p className="cz__note">{test ? "Mode test (admin) : aucun paiement, la vidéo part directement en préparation." : "Paiement sécurisé par FlexPay · M-Pesa, Orange Money, Airtel Money"}</p>
              </div>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}

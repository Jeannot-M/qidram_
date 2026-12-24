"use client";

import "@xyflow/react/dist/style.css";
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import CopyButton from "./CopyButton";
import type { PrevizPlan } from "./PrevizPlayer";
import { sceneKey, type SceneChange } from "@/lib/wedding/scenes";
import type { WeddingReading, WeddingScript } from "@/lib/wedding/types";

// Le moteur 3D n'est chargé que quand on ouvre une previz.
const PrevizPlayer = dynamic(() => import("./PrevizPlayer"), {
  ssr: false,
  loading: () => (
    <div className="pv pv--loading" role="status">
      Ouverture de la previz…
    </div>
  ),
});

const PrevizGrid = dynamic(
  () => import("./PrevizPlayer").then((m) => m.PrevizGrid),
  {
    ssr: false,
    loading: () => <p className="sx__text">Ouverture des vignettes…</p>,
  },
);

type Pic = { src?: string; busy: boolean };

/** Tout ce que le canvas d'un couple affiche (préparé côté serveur). */
export type WeddingView = {
  id: string;
  number: string;
  a: string;
  b: string;
  seconds: number;
  format: string;
  /** « réaliste » ou « animé » : le rendu choisi par le client. */
  render: string;
  story: string;
  stage: string;
  stageLabel: string;
  working: boolean;
  error?: string;
  photos: { a?: string; b?: string };
  sheets: { a: Pic; b: Pic };
  /** Portrait de face fait d'abord depuis la photo : la fiche part de ce visage. */
  faces: { a: Pic; b: Pic };
  /** Variantes demandées, par image (« fa », « a », « p1 »…). */
  variants: Record<string, (Pic & { error?: string })[]>;
  reading?: WeddingReading;
  places: (WeddingReading["places"][number] & Pic)[];
  script?: WeddingScript;
  /** Pourquoi le plan de previz n’a pas pu être écrit. */
  previzError?: string;
  /** Scènes supprimées, que l’on peut remettre. */
  removed: { at: string; index: number; narration: string; seconds: number }[];
  log: { at: string; msg: string; level?: string }[];
};

type Action = (form: FormData) => Promise<void>;
type Kind =
  | "photo"
  | "story"
  | "read"
  | "script"
  | "sheet"
  | "place"
  | "previz"
  | "scene";
type Data = {
  kind: Kind;
  title: string;
  sub: string;
  img?: string;
  state: "ok" | "wait" | "idle";
  /** Sur une carte de scène : où en est sa previz. */
  previz?: "ok" | "wait" | "idle";
  selected: boolean;
};

const GLYPH: Record<Kind, string> = {
  photo: "◉",
  story: "❝",
  read: "◎",
  script: "✎",
  sheet: "◇",
  place: "⌂",
  previz: "▦",
  scene: "▶",
};

function CardNode({ data }: NodeProps<Node<Data>>) {
  return (
    <div
      className="wnode"
      data-kind={data.kind}
      data-state={data.state}
      data-selected={data.selected}
    >
      <Handle type="target" position={Position.Top} className="fnode__port" />
      {data.img ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={data.img} alt="" className="wnode__img" />
      ) : (
        <span className="wnode__ph" aria-hidden="true">
          {data.state === "wait" ? "…" : GLYPH[data.kind]}
        </span>
      )}
      <span className="wnode__text">
        <b>{data.title}</b>
        <small>{data.sub}</small>
      </span>
      {data.previz && (
        <span
          className="wnode__pv"
          data-state={data.previz}
          title={
            data.previz === "ok"
              ? "Previz prête"
              : data.previz === "wait"
                ? "Previz en cours"
                : "Previz à écrire"
          }
        >
          3D
        </span>
      )}
      <Handle
        type="source"
        position={Position.Bottom}
        className="fnode__port"
      />
    </div>
  );
}

const nodeTypes = { card: CardNode };
const GX = 230;
const GY = 170;
const PER_ROW = 5;

export default function WeddingCanvas({
  v,
  restart,
  redo,
  vary,
  apply,
  plan,
  remove,
  restore,
}: {
  v: WeddingView;
  restart: Action;
  redo: Action;
  vary: Action;
  apply: Action;
  plan: PrevizPlan;
  remove: (index: number, key: string) => Promise<SceneChange>;
  restore: (at: string) => Promise<SceneChange>;
}) {
  const router = useRouter();
  const [previz, setPreviz] = useState<number | null>(null);
  const [open, setOpen] = useState("read");
  const [zoom, setZoom] = useState<{ src: string; name: string } | null>(null);
  // La suppression d’une scène : on demande, on supprime, puis on peut annuler.
  const [asking, setAsking] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ text: string; at?: string } | null>(
    null,
  );
  const [changing, startChange] = useTransition();
  // Le plan de previz : demandé depuis le nœud ou le lecteur, suivi au même endroit.
  const [planning, setPlanning] = useState(false);
  const [planProblem, setPlanProblem] = useState("");
  const planAll: PrevizPlan = async () => {
    setPlanning(true);
    setPlanProblem("");
    let done: Awaited<ReturnType<PrevizPlan>>;
    try {
      done = await plan();
    } catch {
      done = {
        ok: false,
        reason: "Le plan n’a pas pu être écrit. Réessayez dans un instant.",
      };
    }
    if (!done.ok) setPlanProblem(done.reason);
    setPlanning(false);
    return done;
  };
  const s = v.script;
  const r = v.reading;

  const change = (
    job: () => Promise<SceneChange>,
    done: (at: string, index: number) => void,
  ) =>
    startChange(async () => {
      try {
        const res = await job();
        if (res.ok) done(res.at, res.index);
        else setNotice({ text: res.reason });
      } catch {
        setNotice({
          text: "La demande n’est pas passée. Vérifiez la connexion, puis recommencez.",
        });
      }
      setAsking(null);
    });
  const show = (i: number) => {
    setOpen(`scene-${i}`);
    setPreviz((p) => (p === null ? null : i));
  };
  const removeAt = (i: number) => {
    const scene = s?.scenes[i];
    if (!scene) return;
    const left = s.scenes.length - 1;
    change(
      () => remove(i, sceneKey(scene)),
      (at) => {
        show(Math.min(i, left - 1));
        setNotice({ text: `Scène ${i + 1} supprimée.`, at });
      },
    );
  };
  const restoreAt = (at: string) =>
    change(
      () => restore(at),
      (_, index) => {
        show(index);
        setNotice({ text: `Scène ${index + 1} remise dans le film.` });
      },
    );

  // Pendant la préparation, le canvas se met à jour tout seul.
  useEffect(() => {
    if (!v.working) return;
    const t = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(t);
  }, [v.working, router]);

  useEffect(() => {
    if (!zoom) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setZoom(null);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [zoom]);

  const { nodes, edges } = useMemo(() => {
    const st = (ok: boolean, busy = false): Data["state"] =>
      ok ? "ok" : busy || v.working ? "wait" : "idle";
    const n: Node<Data>[] = [];
    const e: Edge[] = [];
    const add = (
      id: string,
      x: number,
      y: number,
      data: Omit<Data, "selected">,
    ) =>
      n.push({
        id,
        type: "card",
        position: { x, y },
        data: { ...data, selected: open === id },
      });
    const link = (from: string, to: string, soft = false) =>
      e.push({
        id: `${from}>${to}`,
        source: from,
        target: to,
        className: soft ? "fedge fedge--source" : "fedge",
        animated: !soft && v.working,
      });

    const places = v.places;
    const width = Math.max(
      3,
      places.length,
      Math.min(PER_ROW, s?.scenes.length ?? 0),
    );
    const mid = ((width - 1) * GX) / 2;
    const row = (count: number, i: number) =>
      mid - ((count - 1) * GX) / 2 + i * GX;

    // 1. Ce que le couple a donné
    add("photo-a", row(3, 0), 0, {
      kind: "photo",
      title: `Photo · ${v.a}`,
      sub: "Envoyée par le couple",
      img: v.photos.a,
      state: st(!!v.photos.a),
    });
    add("story", row(3, 1), 0, {
      kind: "story",
      title: "Leur histoire",
      sub: `${v.story.length} caractères`,
      state: "ok",
    });
    add("photo-b", row(3, 2), 0, {
      kind: "photo",
      title: `Photo · ${v.b}`,
      sub: "Envoyée par le couple",
      img: v.photos.b,
      state: st(!!v.photos.b),
    });

    // 2. La lecture, puis le scénario
    add("read", row(3, 1), GY, {
      kind: "read",
      title: "Lecture de l’histoire",
      sub: r
        ? `${r.moments.length} moments · ${r.places.length} lieux`
        : "Claude lit…",
      state: st(!!r),
    });
    add("script", row(3, 1), GY * 2, {
      kind: "script",
      title: "Scénario",
      sub: s
        ? `${s.scenes.length} scènes · ${v.render} · ${v.format} · ${v.seconds} s`
        : `Film ${v.render} · ${v.format} · ${v.seconds} s`,
      state: st(!!s),
    });
    link("story", "read");
    link("read", "script");

    // 3. Les fiches, faites uniquement depuis les photos
    add("sheet-a", row(3, 0), GY * 2, {
      kind: "sheet",
      title: `Fiche · ${v.a}`,
      sub: v.sheets.a.src ? "3 vues · depuis sa photo" : "Après le scénario",
      img: v.sheets.a.src,
      state: st(!!v.sheets.a.src, v.sheets.a.busy),
    });
    add("sheet-b", row(3, 2), GY * 2, {
      kind: "sheet",
      title: `Fiche · ${v.b}`,
      sub: v.sheets.b.src ? "3 vues · depuis sa photo" : "Après le scénario",
      img: v.sheets.b.src,
      state: st(!!v.sheets.b.src, v.sheets.b.busy),
    });
    link("photo-a", "sheet-a");
    link("photo-b", "sheet-b");
    link("script", "sheet-a", true);
    link("script", "sheet-b", true);

    // 4. Les lieux de leur histoire
    places.forEach((p, i) => {
      add(`place-${p.id}`, row(places.length, i), GY * 3, {
        kind: "place",
        title: p.name,
        sub: p.src ? "Décor prêt" : "Décor vide",
        img: p.src,
        state: st(!!p.src, p.busy),
      });
      link("read", `place-${p.id}`, true);
    });

    // 5. Une carte par scène, avec l’état de sa previz
    const total = s?.scenes.length ?? 0;
    const ready = s?.scenes.filter((x) => x.previz).length ?? 0;
    // Écrite toute seule juste après le scénario, sauf si elle a échoué.
    const writing =
      planning || (v.working && !!s && !ready && !v.previzError);
    const previzState = (has: boolean): Data["state"] =>
      writing ? "wait" : has ? "ok" : "idle";
    const top = GY * 4.2;
    s?.scenes.forEach((sc, i) => {
      const id = `scene-${i}`;
      const perRow = Math.min(PER_ROW, s.scenes.length);
      const place = places.find((p) => p.id === sc.place);
      add(
        id,
        row(perRow, i % PER_ROW),
        top + Math.floor(i / PER_ROW) * GY * 0.8,
        {
          kind: "scene",
          title: `Scène ${i + 1} · ${sc.seconds} s`,
          sub: `${place?.name ?? "—"} · ${castName(sc.cast, v)}`,
          img: place?.src,
          state: "ok",
          previz: previzState(!!sc.previz),
        },
      );
      link(i === 0 ? "script" : `scene-${i - 1}`, id);
    });

    // 6. La previz en blocs, faite à partir de toutes les scènes
    const bottom = top + Math.ceil(total / PER_ROW) * GY * 0.8 + GY * 0.1;
    add("previz", row(3, 1), bottom, {
      kind: "previz",
      title: "Previz 3D",
      sub: !s
        ? "Après le scénario"
        : writing
          ? `Écriture · ${total} scènes…`
          : ready
            ? `${ready} / ${total} scènes prêtes`
            : v.previzError
              ? "Échec · à relancer"
              : "À écrire",
      state: previzState(total > 0 && ready === total),
    });
    link(total ? `scene-${total - 1}` : "script", "previz");
    return { nodes: n, edges: e };
  }, [v, s, r, open, planning]);

  return (
    <div className="sx wx">
      <header className="sx__bar">
        <Link href="/admin/studio/mariages" className="sx__back">
          ← Mariages
        </Link>
        <h1 className="sx__title">{s?.title ?? `${v.a} & ${v.b}`}</h1>
        <span
          className="sx__pill"
          data-state={v.working ? "run" : v.stage === "done" ? "ok" : "demo"}
        >
          <i aria-hidden="true" />
          {v.stageLabel}
        </span>
        <nav className="sx__nav">
          {s && (
            <button
              type="button"
              className="sx__btn sx__btn--main"
              onClick={() =>
                setPreviz(open.startsWith("scene-") ? Number(open.slice(6)) : 0)
              }
            >
              ▶ Previz 3D
            </button>
          )}
          {s && <CopyButton text={dossier(v)} label="Copier tout le dossier" />}
          {v.stage === "failed" && (
            <form action={restart}>
              <input type="hidden" name="id" value={v.id} />
              <button className="sx__btn">Relancer</button>
            </form>
          )}
        </nav>
      </header>

      <div className="sx__body">
        <section
          className="sx__canvas"
          aria-label={`Le film de ${v.a} et ${v.b}`}
        >
          <div className="canvas" data-running={v.working}>
            <div className="canvas__board">
              <ReactFlow
                nodes={nodes}
                edges={edges}
                nodeTypes={nodeTypes}
                fitView
                fitViewOptions={{ padding: 0.1 }}
                nodesDraggable
                nodesConnectable={false}
                onNodeClick={(_, node) => setOpen(node.id)}
                proOptions={{ hideAttribution: true }}
                minZoom={0.2}
                maxZoom={1.6}
              >
                <Background
                  variant={BackgroundVariant.Dots}
                  gap={18}
                  size={1.2}
                  color="#d9cdd0"
                />
                <Controls showInteractive={false} position="bottom-left" />
              </ReactFlow>
              <p className="canvas__live">
                <span aria-hidden="true" />
                {v.working
                  ? "Le moteur prépare le film"
                  : `${v.number} · ${v.render} · ${v.format} · ${v.seconds} s`}
              </p>
            </div>
          </div>
        </section>

        <aside className="sx__side wx__side" aria-label="Détail du nœud">
          <div className="sx__panel">
            <Panel
              id={open}
              v={v}
              redo={redo}
              vary={vary}
              apply={apply}
              onZoom={setZoom}
              onPreviz={setPreviz}
              plan={planAll}
              planning={planning}
              planProblem={planProblem}
              onRemove={setAsking}
              onRestore={restoreAt}
              changing={changing}
            />
          </div>
        </aside>
      </div>

      {previz !== null && s && (
        <PrevizPlayer
          scenes={s.scenes}
          index={Math.min(previz, s.scenes.length - 1)}
          names={{ a: v.a, b: v.b }}
          places={v.places}
          number={v.number}
          format={v.format}
          plan={planAll}
          planning={planning}
          onScene={(i) => {
            setPreviz(i);
            setOpen(`scene-${i}`);
          }}
          onClose={() => setPreviz(null)}
          onRemove={v.working ? undefined : setAsking}
        />
      )}

      {asking !== null && s?.scenes[asking] && (
        <RemoveDialog
          scenes={s.scenes}
          index={asking}
          ordered={v.seconds}
          busy={changing}
          onConfirm={() => removeAt(asking)}
          onCancel={() => setAsking(null)}
        />
      )}

      {notice && (
        <div className="wx__notice" role="status">
          <span>{notice.text}</span>
          {notice.at && (
            <button
              type="button"
              onClick={() => restoreAt(notice.at!)}
              disabled={changing}
            >
              Annuler
            </button>
          )}
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Fermer le message"
          >
            ×
          </button>
        </div>
      )}

      {zoom && (
        <div
          className="wx__zoom"
          role="dialog"
          aria-modal="true"
          aria-label="Aperçu de l’image"
          onClick={() => setZoom(null)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={zoom.src} alt="" onClick={(e) => e.stopPropagation()} />
          <div className="wx__zoom-bar" onClick={(e) => e.stopPropagation()}>
            <a className="wx__tool" href={zoom.src} download={zoom.name}>
              <Icon d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 20h14" />{" "}
              Télécharger
            </a>
            <button className="wx__tool" onClick={() => setZoom(null)}>
              <Icon d="M6 6l12 12M18 6L6 18" /> Fermer
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.round(seconds) % 60).padStart(2, "0")}`;

/** Avant de supprimer : quelle scène, et ce que cela change pour le film. */
function RemoveDialog({
  scenes,
  index,
  ordered,
  busy,
  onConfirm,
  onCancel,
}: {
  scenes: WeddingScript["scenes"];
  index: number;
  ordered: number;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = box.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  const total = scenes.reduce((sum, x) => sum + (x.seconds || 0), 0);
  const after = total - (scenes[index].seconds || 0);
  return (
    <dialog
      ref={box}
      className="wx__ask"
      aria-labelledby="wx-ask-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onCancel();
      }}
    >
      <h2 id="wx-ask-title">Supprimer la scène {index + 1} ?</h2>
      <p className="wx__ask-voice">« {scenes[index].narration} »</p>
      <p>
        Le film passe de {clock(total)} à {clock(after)}.
        {after < ordered && (
          <> Le client a commandé {clock(ordered)}.</>
        )}
        {index < scenes.length - 1 && (
          <> Les scènes suivantes changent de numéro.</>
        )}
      </p>
      <p>Vous pourrez la remettre depuis le panneau Scénario.</p>
      <div className="wx__ask-bar">
        <button
          type="button"
          className="sx__btn"
          onClick={onCancel}
          disabled={busy}
          autoFocus
        >
          Garder la scène
        </button>
        <button
          type="button"
          className="sx__btn sx__btn--main"
          onClick={onConfirm}
          disabled={busy}
        >
          {busy ? "Suppression…" : "Supprimer la scène"}
        </button>
      </div>
    </dialog>
  );
}

function Icon({ d }: { d: string }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d={d}
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function castName(cast: ("a" | "b")[], v: WeddingView) {
  return cast.map((k) => (k === "a" ? v.a : v.b)).join(" et ") || "Décor seul";
}

/** Le pack d'une scène : ce qu'il faut coller pour la previz et la vidéo. */
/** Les temps forts d'une scène, un par ligne, avec leur seconde. */
const beatsText = (sc: { beats?: { t: number; text: string }[] }) =>
  (sc.beats ?? []).map((b) => `${b.t} s : ${b.text}`).join("\n");
/** Les répliques : où la voix off se tait, qui parle, et quoi. */
const linesText = (
  sc: {
    lines?: {
      who: "a" | "b";
      t: number;
      text: string;
      after: string;
      tone?: string;
    }[];
  },
  v: WeddingView,
) =>
  (sc.lines ?? [])
    .map(
      (l) =>
        `${l.t} s · ${l.who === "a" ? v.a : v.b} : « ${l.text} »${l.tone ? ` (${l.tone})` : ""}${l.after ? `\n  la voix off se tait après « ${l.after} », puis reprend` : ""}`,
    )
    .join("\n");

function scenePack(v: WeddingView, i: number) {
  const s = v.script!;
  const sc = s.scenes[i];
  const place = v.places.find((p) => p.id === sc.place);
  return [
    `SCÈNE ${i + 1} / ${s.scenes.length} · ${sc.seconds} s · ${v.render} · format ${v.format} · ${castName(sc.cast, v)}`,
    `Voix off : ${sc.narration}`,
    place ? `Lieu : ${place.name} — ${place.look} (${place.time})` : "",
    `Plan : ${sc.shot}`,
    sc.beats?.length ? `Temps forts :\n${beatsText(sc)}` : "",
    sc.lines?.length
      ? `Répliques (la voix off se tait) :\n${linesText(sc, v)}`
      : "",
    `Style : ${s.style}`,
    s.palette ? `Palette : ${s.palette}` : "",
    ...sc.cast.map(
      (k) =>
        `Person ${k.toUpperCase()} (${k === "a" ? v.a : v.b}) : ${s.people[k]}`,
    ),
    `Image clé : ${sc.image}`,
    `Vidéo : ${sc.video}`,
  ]
    .filter(Boolean)
    .join("\n");
}

function dossier(v: WeddingView) {
  const s = v.script!;
  return [
    `${s.title} — ${s.logline}`,
    `Rendu : ${v.render} · format : ${v.format} · durée : ${v.seconds} s`,
    `\nSTYLE\n${s.style}`,
    s.palette ? `\nPALETTE\n${s.palette}` : "",
    `\nPERSON A (${v.a})\n${s.people.a}`,
    `\nPERSON B (${v.b})\n${s.people.b}`,
    `\nLIEUX\n${v.places.map((p) => `${p.id} · ${p.name} : ${p.look} (${p.time})`).join("\n")}`,
    `\nMUSIQUE\n${s.music}`,
    s.credits
      ? `\nGÉNÉRIQUE DE FIN (à l'écran, après la dernière scène)\n${s.credits}`
      : "",
    ...s.scenes.map((_, i) => `\n${scenePack(v, i)}`),
  ].join("\n");
}

function Block({ title, text }: { title: string; text: string }) {
  return (
    <div className="wed__block">
      <div className="wed__block-top">
        <span>{title}</span>
        <CopyButton text={text} />
      </div>
      <p>{text}</p>
    </div>
  );
}

/** Une image du studio : on la voit d'abord, puis on la télécharge ou on la refait. */
function Picture({
  pic,
  name,
  label,
  asset,
  v,
  redo,
  onZoom,
}: {
  pic: Pic;
  name: string;
  label: string;
  asset?: string;
  v: WeddingView;
  redo: Action;
  onZoom: (z: { src: string; name: string }) => void;
}) {
  if (!pic.src)
    return (
      <p className="sx__text">
        {pic.busy
          ? "En cours de dessin… elle apparaîtra ici toute seule."
          : "Pas encore prête : elle apparaîtra ici toute seule."}
      </p>
    );
  const src = pic.src;
  return (
    <figure className="wx__pic">
      <button
        className="wx__pic-btn"
        onClick={() => onZoom({ src, name })}
        aria-label={`Voir ${label} en grand`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={label} />
      </button>
      <figcaption className="wx__tools">
        <button className="wx__tool" onClick={() => onZoom({ src, name })}>
          <Icon d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12zM12 15a3 3 0 100-6 3 3 0 000 6z" />{" "}
          Voir
        </button>
        <a className="wx__tool" href={src} download={name}>
          <Icon d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 20h14" /> Télécharger
        </a>
        {asset && (
          <form
            action={redo}
            onSubmit={(e) => {
              if (
                !confirm(
                  `Refaire « ${label} » ? Cela consomme des crédits Kie.`,
                )
              )
                e.preventDefault();
            }}
          >
            <input type="hidden" name="id" value={v.id} />
            <input type="hidden" name="asset" value={asset} />
            <button className="wx__tool">
              <Icon d="M20 11a8 8 0 10-2.3 5.7M20 5v6h-6" /> Relancer
            </button>
          </form>
        )}
      </figcaption>
    </figure>
  );
}

/** Plusieurs essais d'une même image : on en demande 1 à 4, on compare, on applique celle qui convient. */
function Variants({
  asset,
  label,
  current,
  v,
  vary,
  apply,
  onZoom,
}: {
  asset: string;
  label: string;
  current?: string;
  v: WeddingView;
  vary: Action;
  apply: Action;
  onZoom: (z: { src: string; name: string }) => void;
}) {
  const list = v.variants[asset] ?? [];
  const same = (a?: string, b?: string) =>
    !!a && !!b && a.split("?")[0] === b.split("?")[0];
  return (
    <section className="wx__vars" aria-label={`Variantes : ${label}`}>
      <form
        className="wx__vars-ask"
        action={vary}
        onSubmit={(e) => {
          const n = Number(new FormData(e.currentTarget).get("count"));
          if (
            !confirm(
              `Générer ${n} variante${n > 1 ? "s" : ""} de « ${label} » ? Chacune consomme des crédits Kie.`,
            )
          )
            e.preventDefault();
        }}
      >
        <input type="hidden" name="id" value={v.id} />
        <input type="hidden" name="asset" value={asset} />
        <span className="wx__vars-title">Variantes</span>
        <span
          className="wx__seg"
          role="radiogroup"
          aria-label="Nombre de variantes"
        >
          {[1, 2, 3, 4].map((n) => (
            <label key={n}>
              <input
                type="radio"
                name="count"
                value={n}
                defaultChecked={n === 4}
              />
              <span>{n}</span>
            </label>
          ))}
        </span>
        <button className="wx__tool">Générer</button>
      </form>
      {list.length > 0 && (
        <ul className="wx__vars-grid">
          {list.map((p, i) => (
            <li key={i} data-on={same(p.src, current) || undefined}>
              {p.src ? (
                <>
                  <button
                    className="wx__vars-pic"
                    onClick={() =>
                      onZoom({
                        src: p.src!,
                        name: `${v.number}-${asset}-variante-${i + 1}.jpg`,
                      })
                    }
                    aria-label={`Voir la variante ${i + 1} en grand`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.src} alt={`Variante ${i + 1}`} />
                  </button>
                  {same(p.src, current) ? (
                    <span className="wx__vars-on">Appliquée</span>
                  ) : (
                    <form action={apply}>
                      <input type="hidden" name="id" value={v.id} />
                      <input type="hidden" name="asset" value={asset} />
                      <input type="hidden" name="index" value={i} />
                      <button className="wx__vars-use">Appliquer</button>
                    </form>
                  )}
                </>
              ) : (
                <span className="wx__vars-wait">
                  {p.error ? "Ratée" : "En cours…"}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Panel({
  id,
  v,
  redo,
  vary,
  apply,
  onZoom,
  onPreviz,
  plan,
  planning,
  planProblem,
  onRemove,
  onRestore,
  changing,
}: {
  id: string;
  v: WeddingView;
  redo: Action;
  vary: Action;
  apply: Action;
  onZoom: (z: { src: string; name: string }) => void;
  onPreviz: (scene: number) => void;
  plan: PrevizPlan;
  planning: boolean;
  planProblem: string;
  onRemove: (scene: number) => void;
  onRestore: (at: string) => void;
  changing: boolean;
}) {
  const s = v.script;
  const r = v.reading;
  const pic = { v, redo, onZoom };
  const vars = { v, vary, apply, onZoom };

  if (id === "photo-a" || id === "photo-b") {
    const k = id === "photo-a" ? "a" : "b";
    return (
      <>
        <p className="sx__eyebrow">Donnée par le couple</p>
        <h2>Photo de {k === "a" ? v.a : v.b}</h2>
        <Picture
          pic={{ src: v.photos[k], busy: false }}
          name={`${v.number}-photo-${k}.jpg`}
          label="Photo"
          {...pic}
        />
        <p className="sx__text">
          C’est la seule source du visage : aucune personne n’est inventée par
          l’IA.
        </p>
        <h3 className="wx__h3">Portrait de face</h3>
        <Picture
          pic={v.faces[k]}
          name={`${v.number}-portrait-${k}.jpg`}
          label={`Portrait de ${k === "a" ? v.a : v.b}`}
          {...pic}
        />
        <p className="sx__text">
          La fiche part de ce visage. Si la ressemblance n’y est pas, générez
          des variantes et appliquez la meilleure : la fiche sera refaite à
          partir d’elle.
        </p>
        <Variants
          asset={`f${k}`}
          label={`Portrait de ${k === "a" ? v.a : v.b}`}
          current={v.faces[k].src}
          {...vars}
        />
      </>
    );
  }
  if (id === "story") {
    return (
      <>
        <p className="sx__eyebrow">Donnée par le couple</p>
        <h2>Leur histoire</h2>
        <Block title="Avec leurs mots" text={v.story} />
      </>
    );
  }
  if (id === "sheet-a" || id === "sheet-b") {
    const k = id === "sheet-a" ? "a" : "b";
    const label = `Fiche de ${k === "a" ? v.a : v.b}`;
    return (
      <>
        <p className="sx__eyebrow">Fiche personnage · depuis sa photo</p>
        <h2>{k === "a" ? v.a : v.b}</h2>
        <Picture
          pic={v.sheets[k]}
          name={`${v.number}-fiche-${k}.jpg`}
          label={label}
          asset={k}
          {...pic}
        />
        <Variants asset={k} label={label} current={v.sheets[k].src} {...vars} />
        <p className="sx__text">
          Trois vues sur une image : le visage de face comme une photo de
          passeport, le corps de face sans la tête, la personne entière de dos.
        </p>
        {s && <Block title="Tenue (anglais)" text={s.people[k]} />}
      </>
    );
  }
  if (id.startsWith("place-")) {
    const p = v.places.find((x) => `place-${x.id}` === id);
    if (!p) return null;
    const used =
      s?.scenes
        .map((sc, i) => (sc.place === p.id ? i + 1 : 0))
        .filter(Boolean) ?? [];
    return (
      <>
        <p className="sx__eyebrow">Lieu · décor sans personne</p>
        <h2>{p.name}</h2>
        <Picture
          pic={p}
          name={`${v.number}-lieu-${p.id}.jpg`}
          label={p.name}
          asset={p.id}
          {...pic}
        />
        <Variants asset={p.id} label={p.name} current={p.src} {...vars} />
        <div className="wx__stack">
          <Block title="Description du lieu (anglais)" text={p.look} />
          <Block title="Moment et lumière" text={p.time} />
        </div>
        {used.length > 0 && (
          <p className="sx__text">Utilisé dans les scènes {used.join(", ")}.</p>
        )}
      </>
    );
  }
  if (id === "script") {
    return (
      <>
        <p className="sx__eyebrow">Claude · scénario</p>
        <h2>{s?.title ?? "Le scénario"}</h2>
        {s ? (
          <div className="wx__stack">
            <p className="wed__logline">{s.logline}</p>
            <Block
              title="Toute la voix off"
              text={s.scenes
                .map((sc, i) => `${i + 1}. ${sc.narration}`)
                .join("\n")}
            />
            <Block title="Style visuel (anglais)" text={s.style} />
            {s.palette && (
              <Block title="Palette du film (anglais)" text={s.palette} />
            )}
            <Block title="Musique conseillée" text={s.music} />
            {s.credits && (
              <Block
                title="Générique de fin (remerciements)"
                text={s.credits}
              />
            )}
            {v.removed.length > 0 && (
              <section>
                <h3 className="wx__h3">Scènes supprimées</h3>
                <ul className="wx__removed">
                  {v.removed.map((x) => (
                    <li key={x.at}>
                      <span>
                        <b>
                          Ancienne scène {x.index + 1} · {x.seconds} s
                        </b>
                        {x.narration}
                      </span>
                      <button
                        type="button"
                        className="wx__tool"
                        onClick={() => onRestore(x.at)}
                        disabled={changing || v.working}
                      >
                        Remettre
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        ) : (
          <p className="sx__text">Il s’écrit après la lecture de l’histoire.</p>
        )}
      </>
    );
  }
  if (id === "previz") {
    const total = s?.scenes.length ?? 0;
    const ready = s?.scenes.filter((x) => x.previz).length ?? 0;
    const writing = planning || (v.working && !!s && !ready && !v.previzError);
    const problem = planProblem || (ready < total ? v.previzError : "");
    return (
      <>
        <p className="sx__eyebrow">Brouillon du film en blocs</p>
        <h2>Previz 3D</h2>
        {!s ? (
          <p className="sx__text">
            Elle s’écrit toute seule après le scénario.
          </p>
        ) : (
          <>
            <p className="sx__text" role="status">
              {writing
                ? `L’IA place les personnes, le décor et la caméra des ${total} scènes. Une à deux minutes…`
                : `${ready} scène${ready > 1 ? "s" : ""} prête${ready > 1 ? "s" : ""} sur ${total}.`}
            </p>
            <progress
              className="wx__pvbar"
              aria-label="Avancement de la previz"
              max={total}
              value={writing ? undefined : ready}
            />
            {problem && !writing && <p className="sx__warn">{problem}</p>}
            <div className="wx__copyall">
              {ready > 0 && (
                <button
                  type="button"
                  className="sx__btn sx__btn--main"
                  onClick={() =>
                    onPreviz(s.scenes.findIndex((x) => x.previz))
                  }
                >
                  ▶ Voir le film en previz
                </button>
              )}
              <button
                type="button"
                className={ready ? "sx__btn" : "sx__btn sx__btn--main"}
                disabled={writing}
                onClick={() => {
                  if (
                    !ready ||
                    confirm(
                      "Refaire la previz de toutes les scènes ? L’ancienne est remplacée, et cela consomme des crédits.",
                    )
                  )
                    void plan();
                }}
              >
                {writing
                  ? "Écriture en cours…"
                  : ready
                    ? "Tout refaire"
                    : "Écrire la previz"}
              </button>
            </div>
            <PrevizGrid
              scenes={s.scenes}
              format={v.format}
              planning={writing}
              onOpen={onPreviz}
            />
          </>
        )}
      </>
    );
  }
  if (id.startsWith("scene-") && s?.scenes.length) {
    // La dernière scène a pu être supprimée : on montre alors celle d’avant.
    const i = Math.min(Number(id.slice(6)), s.scenes.length - 1);
    const sc = s.scenes[i];
    const place = v.places.find((p) => p.id === sc.place);
    const refs: { key: string; label: string; src?: string }[] = [
      ...sc.cast.map((k) => ({
        key: k,
        label: k === "a" ? v.a : v.b,
        src: v.sheets[k].src,
      })),
      ...(place ? [{ key: place.id, label: place.name, src: place.src }] : []),
    ];
    return (
      <>
        <p className="sx__eyebrow">
          Scène {i + 1} sur {s.scenes.length} · {sc.seconds} s
        </p>
        <h2>{place?.name ?? "Scène"}</h2>
        <p className="wed__voice">« {sc.narration} »</p>
        <div className="wx__copyall">
          <button
            type="button"
            className="sx__btn sx__btn--main"
            onClick={() => onPreviz(i)}
          >
            {sc.previz ? "Voir la previz en mouvement" : "Previz à écrire"}
          </button>
          <CopyButton
            text={scenePack(v, i)}
            label="Copier le pack de la scène"
          />
        </div>
        {refs.some((x) => x.src) && (
          <>
            <h3 className="wx__h3">Références à donner</h3>
            <div className="wx__refs">
              {refs.map((x) =>
                x.src ? (
                  <button
                    key={x.key}
                    onClick={() =>
                      onZoom({ src: x.src!, name: `${v.number}-${x.key}.jpg` })
                    }
                    title={`Voir : ${x.label}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={x.src} alt={x.label} />
                    <span>{x.label}</span>
                  </button>
                ) : null,
              )}
            </div>
          </>
        )}
        <div className="wx__stack">
          <Block title="Voix off" text={sc.narration} />
          <Block title="Plan (caméra)" text={sc.shot} />
          {!!sc.beats?.length && (
            <Block title="Temps forts" text={beatsText(sc)} />
          )}
          {!!sc.lines?.length && (
            <Block
              title="Répliques (la voix off se tait)"
              text={linesText(sc, v)}
            />
          )}
          <Block title="Image clé" text={sc.image} />
          <Block title="Vidéo" text={sc.video} />
        </div>
        {s.scenes.length > 1 && (
          <button
            type="button"
            className="wx__tool wx__remove"
            onClick={() => onRemove(i)}
            disabled={v.working || changing}
          >
            <Icon d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />{" "}
            Supprimer la scène
          </button>
        )}
      </>
    );
  }
  // la lecture
  return (
    <>
      <p className="sx__eyebrow">Claude · {v.stageLabel}</p>
      <h2>Lecture de l’histoire</h2>
      {v.error && <p className="sx__warn">{v.error}</p>}
      {r ? (
        <div className="wx__stack">
          <p className="wed__logline">{r.summary}</p>
          <ol className="wx__moments">
            {r.moments.map((m, i) => (
              <li key={i}>
                <b>{m.title}</b>
                <span>{m.detail}</span>
              </li>
            ))}
          </ol>
          <Block title="Ton du film" text={r.tone} />
          {r.details.length > 0 && (
            <Block title="Détails vrais à garder" text={r.details.join("\n")} />
          )}
        </div>
      ) : (
        <p className="sx__text">
          {v.working
            ? "Claude lit leur histoire : moments clés, ton, détails et lieux…"
            : "Pas encore lue."}
        </p>
      )}
      <h3 className="wx__h3">Journal</h3>
      <ol className="studio__log">
        {[...v.log].reverse().map((l, i) => (
          <li key={i} data-level={l.level ?? "info"}>
            <time>
              {new Date(l.at).toLocaleTimeString("fr-FR", {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </time>{" "}
            {l.msg}
          </li>
        ))}
      </ol>
    </>
  );
}

"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";

/** Une page du livre telle que le studio la connaît. */
export type ReaderPage = {
  key: string;
  label: string;
  text?: string;
  img?: string;
  state: string;
};

type Leaf =
  | { kind: "cover"; img?: string; title: string; child: string }
  | { kind: "picture"; img?: string; n: number; working: boolean }
  | { kind: "text"; text: string; n: number }
  | { kind: "end"; child: string };

type Props = {
  title: string;
  child: string;
  pages: ReaderPage[];
  pdf?: string;
  onClose: () => void;
};

const FLIP_MS = 900;
const easeInOut = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

/** Toutes les faces du livre dans l'ordre : couverture, puis image et texte de chaque page, puis la fin. */
function leavesOf(p: Props): Leaf[] {
  const cover = p.pages.find((x) => x.key === "cover");
  const inner = p.pages.filter((x) => x.key !== "cover");
  const out: Leaf[] = [
    { kind: "cover", img: cover?.img, title: p.title, child: p.child },
  ];
  inner.forEach((pg, i) => {
    out.push({
      kind: "picture",
      img: pg.img,
      n: i * 2 + 1,
      working: pg.state === "working",
    });
    out.push({ kind: "text", text: pg.text ?? "", n: i * 2 + 2 });
  });
  out.push({ kind: "end", child: p.child });
  return out;
}

/** Les doubles pages : la couverture seule à droite, les pages deux par deux, la fin seule à gauche. */
function spreadsOf(leaves: Leaf[]): (Leaf | null)[][] {
  const s: (Leaf | null)[][] = [[null, leaves[0]]];
  for (let i = 1; i < leaves.length; i += 2)
    s.push([leaves[i], leaves[i + 1] ?? null]);
  return s;
}

function useNarrow() {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const m = window.matchMedia(
      "(max-width: 760px), (orientation: portrait) and (max-width: 1024px)",
    );
    const on = () => setNarrow(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return narrow;
}

const reduced = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function Face({
  leaf,
  side,
}: {
  leaf: Leaf | null;
  side: "left" | "right" | "single";
}) {
  if (!leaf)
    return <div className="br__face br__face--blank" data-side={side} />;
  if (leaf.kind === "cover")
    return (
      <div className="br__face br__face--cover" data-side={side}>
        {leaf.img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={leaf.img} alt="" draggable={false} />
        ) : (
          <span className="br__wait">Couverture en cours de dessin…</span>
        )}
        <div className="br__covertext">
          <h2>{leaf.title}</h2>
          <p>Une histoire pour {leaf.child}</p>
        </div>
      </div>
    );
  if (leaf.kind === "picture")
    return (
      <div className="br__face br__face--pic" data-side={side}>
        {leaf.img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={leaf.img}
            alt={`Illustration, page ${leaf.n}`}
            draggable={false}
          />
        ) : (
          <span className="br__wait">
            {leaf.working
              ? "Illustration en cours de dessin…"
              : "Illustration à venir"}
          </span>
        )}
        <span className="br__num br__num--light">{leaf.n}</span>
      </div>
    );
  if (leaf.kind === "text")
    return (
      <div className="br__face br__face--text" data-side={side}>
        <div className="br__prose">
          {leaf.text ? (
            leaf.text.split(/\n+/).map((para, i) => <p key={i}>{para}</p>)
          ) : (
            <p className="br__soon">Le texte de cette page s’écrit encore.</p>
          )}
        </div>
        <span className="br__num">{leaf.n}</span>
      </div>
    );
  return (
    <div className="br__face br__face--end" data-side={side}>
      <div>
        <span className="br__orn" aria-hidden="true">
          ❦
        </span>
        <p className="br__fin">Fin</p>
        <p className="br__sign">Le livre de {leaf.child} · Qidram</p>
      </div>
    </div>
  );
}

function Btn({
  label,
  onClick,
  children,
  disabled,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className="br__btn"
      onClick={onClick}
      aria-label={label}
      title={label}
      disabled={disabled}
    >
      {children}
    </button>
  );
}

const ico = (d: string) => (
  <svg
    viewBox="0 0 24 24"
    width="19"
    height="19"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={d} />
  </svg>
);

/** Le nombre de bandes de la feuille qui tourne : assez pour qu'elle paraisse courbe. */
const STRIPS = 14;
type Paint = (p: number) => void;
type Side = "left" | "right" | "single";

/**
 * La feuille qui tourne, faite de bandes verticales emboîtées.
 * Chaque bande pivote un peu plus que la précédente : la feuille se courbe comme du papier.
 * geo 1 : la charnière est à gauche de la feuille ; geo -1 : à droite.
 * `p` va de 0 (feuille à plat, pas encore tournée) à 1 (feuille posée de l'autre côté).
 */
function Curl({
  geo,
  front,
  back,
  frontSide,
  backSide,
  single,
  paintRef,
}: {
  geo: 1 | -1;
  front: Leaf | null | "paper";
  back: Leaf | null | "paper";
  frontSide: Side;
  backSide: Side;
  single: boolean;
  paintRef: RefObject<Paint | null>;
}) {
  const strips = useRef<(HTMLDivElement | null)[]>([]);
  const fronts = useRef<(HTMLElement | null)[]>([]);
  const backs = useRef<(HTMLElement | null)[]>([]);
  const box = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    paintRef.current = (p: number) => {
      // La courbure est la plus forte à mi-chemin, nulle au départ et à l'arrivée.
      const bend = 78 * Math.sin(Math.PI * p);
      let prev = 0;
      for (let k = 0; k < STRIPS; k++) {
        const w = Math.pow(k / (STRIPS - 1), 1.7);
        const phi =
          geo === 1
            ? Math.max(-179.6, -180 * p - bend * w)
            : Math.min(179.6, 180 * p + bend * w);
        const el = strips.current[k];
        if (el) el.style.transform = `rotateY(${(phi - prev).toFixed(3)}deg)`;
        prev = phi;
        // La lumière vient de face : plus la bande se détourne, plus elle s'assombrit.
        const c = Math.cos((phi * Math.PI) / 180);
        const f = fronts.current[k];
        const b = backs.current[k];
        if (f) f.style.opacity = (0.55 * (1 - c) * 0.5).toFixed(3);
        if (b) b.style.opacity = (0.55 * (1 + c) * 0.5).toFixed(3);
      }
      // Sur téléphone, la feuille tournée sort de l'écran : elle s'efface en fin de course.
      if (single && box.current)
        box.current.style.opacity =
          p > 0.8 ? String(Math.max(0, (1 - p) / 0.2)) : "1";
    };
    return () => {
      paintRef.current = null;
    };
  }, [geo, single, paintRef]);

  const face = (leaf: Leaf | null | "paper", side: Side) =>
    leaf === "paper" ? (
      <div className="br__face br__face--paper" data-side={side} />
    ) : (
      <Face leaf={leaf} side={side} />
    );

  // Quelle tranche de la page montre chaque bande, au recto et au verso.
  const slice = (k: number, which: "front" | "back") =>
    geo === 1
      ? which === "front"
        ? k
        : STRIPS - 1 - k
      : which === "front"
        ? STRIPS - 1 - k
        : k;

  let node: ReactNode = null;
  for (let k = STRIPS - 1; k >= 0; k--) {
    node = (
      <div
        className="br__strip"
        ref={(el) => {
          strips.current[k] = el;
        }}
      >
        <div className="br__seg">
          <div
            className="br__segin"
            style={{
              width: `${STRIPS * 100}%`,
              left: `${-slice(k, "front") * 100}%`,
            }}
          >
            {face(front, frontSide)}
          </div>
          <i
            className="br__sshade"
            ref={(el) => {
              fronts.current[k] = el;
            }}
          />
        </div>
        <div className="br__seg br__seg--back">
          <div
            className="br__segin"
            style={{
              width: `${STRIPS * 100}%`,
              left: `${-slice(k, "back") * 100}%`,
            }}
          >
            {face(back, backSide)}
          </div>
          <i
            className="br__sshade"
            ref={(el) => {
              backs.current[k] = el;
            }}
          />
        </div>
        {node}
      </div>
    );
  }
  return (
    <div
      ref={box}
      className="br__curl"
      data-geo={geo}
      data-single={single}
      aria-hidden="true"
      style={{ ["--n" as string]: STRIPS }}
    >
      {node}
    </div>
  );
}

export default function BookReader(p: Props) {
  const leaves = useMemo(() => leavesOf(p), [p]);
  const spreads = useMemo(() => spreadsOf(leaves), [leaves]);
  const narrow = useNarrow();
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  // Une seule position : la face ouverte. En double page, on montre la double page qui la contient.
  const [rawAt, setAt] = useState(0);
  // Le livre en direct peut changer pendant la lecture : la page ouverte reste toujours dans le livre.
  const at = Math.max(0, Math.min(rawAt, leaves.length - 1));
  const [flip, setFlip] = useState<null | { dir: 1 | -1; drag: boolean }>(null);
  const [grid, setGrid] = useState(false);
  const [full, setFull] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const paintRef = useRef<Paint | null>(null);
  const castL = useRef<HTMLElement>(null);
  const castR = useRef<HTMLElement>(null);
  const prog = useRef(0);
  const busy = useRef(false);
  const stopAnim = useRef<() => void>(() => {});
  // Les pages demandées pendant qu'une autre tourne : on les tourne ensuite, une à une.
  const queued = useRef(0);
  const turnRef = useRef<(dir: 1 | -1) => void>(() => {});
  const drag = useRef<{
    x0: number;
    y0: number;
    w: number;
    dir?: 1 | -1;
    lx: number;
    lt: number;
    v: number;
  } | null>(null);

  const spreadOfLeaf = (i: number) => (i === 0 ? 0 : Math.ceil(i / 2));
  const firstLeafOf = (s: number) => (s === 0 ? 0 : s * 2 - 1);
  const spread = spreadOfLeaf(at);
  const single = at;
  const setSpread = (s: number) => setAt(firstLeafOf(s));
  const setSingle = (i: number) => setAt(i);

  const lastSpread = spreads.length - 1;
  const lastLeaf = leaves.length - 1;
  const atStart = narrow ? single === 0 : spread === 0;
  const atEnd = narrow ? single === lastLeaf : spread === lastSpread;
  const canGo = (dir: 1 | -1) => (dir === 1 ? !atEnd : !atStart);

  // Sur téléphone, revenir en arrière, c'est reposer à plat une feuille déjà tournée.
  const startP = (dir: 1 | -1) => (narrow && dir === -1 ? 1 : 0);
  const doneP = (dir: 1 | -1) => (narrow && dir === -1 ? 0 : 1);

  const paint = (v: number) => {
    prog.current = v;
    paintRef.current?.(v);
    const shadow = Math.sin(Math.PI * v).toFixed(3);
    if (castL.current) castL.current.style.opacity = shadow;
    if (castR.current) castR.current.style.opacity = shadow;
  };

  const animateTo = (
    target: number,
    ms: number,
    ease: (t: number) => number,
    onEnd: () => void,
  ) => {
    stopAnim.current();
    const from = prog.current;
    const t0 = performance.now();
    let raf = 0;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      clearTimeout(safety);
      paint(target);
      onEnd();
    };
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / ms);
      paint(from + (target - from) * ease(t));
      if (t < 1) raf = requestAnimationFrame(step);
      else finish();
    };
    // Un onglet caché suspend l'animation : on termine quand même la page.
    const safety = window.setTimeout(finish, ms + 400);
    raf = requestAnimationFrame(step);
    stopAnim.current = () => {
      done = true;
      cancelAnimationFrame(raf);
      clearTimeout(safety);
    };
  };

  const endFlip = (committed: boolean, dir: 1 | -1) => {
    if (committed)
      setAt((raw) => {
        const i = Math.max(0, Math.min(raw, leaves.length - 1));
        const next = narrow ? i + dir : firstLeafOf(spreadOfLeaf(i) + dir);
        return Math.max(0, Math.min(next, leaves.length - 1));
      });
    setFlip(null);
    busy.current = false;
    prog.current = 0;
    const q = queued.current;
    if (q) {
      queued.current = q - Math.sign(q);
      requestAnimationFrame(() => turnRef.current(Math.sign(q) as 1 | -1));
    }
  };

  const turn = (dir: 1 | -1) => {
    if (busy.current) {
      queued.current = Math.max(-3, Math.min(3, queued.current + dir));
      return;
    }
    if (!canGo(dir)) return;
    if (reduced()) {
      if (narrow) setSingle(single + dir);
      else setSpread(spread + dir);
      return;
    }
    busy.current = true;
    setFlip({ dir, drag: false });
  };

  // La feuille vient d'apparaître : on la pose à son point de départ, puis on la tourne.
  useLayoutEffect(() => {
    if (!flip) return;
    paint(startP(flip.dir));
    if (!flip.drag)
      animateTo(doneP(flip.dir), FLIP_MS, easeInOut, () =>
        endFlip(true, flip.dir),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flip]);

  useEffect(() => () => stopAnim.current(), []);

  useEffect(() => {
    turnRef.current = turn;
  });

  const go = (target: number) => {
    queued.current = 0;
    setGrid(false);
    if (busy.current) return;
    if (narrow) setSingle(Math.max(0, Math.min(lastLeaf, target)));
    else setSpread(Math.max(0, Math.min(lastSpread, target)));
  };

  // Clavier, défilement bloqué, focus.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    root.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      before?.focus?.();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (grid) setGrid(false);
        else if (document.fullscreenElement) document.exitFullscreen();
        else p.onClose();
        return;
      }
      if (grid) return;
      if (["ArrowRight", "PageDown", " "].includes(e.key)) {
        e.preventDefault();
        turn(1);
      } else if (["ArrowLeft", "PageUp"].includes(e.key)) {
        e.preventDefault();
        turn(-1);
      } else if (e.key === "Home") go(0);
      else if (e.key === "End") go(narrow ? lastLeaf : lastSpread);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    const on = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);

  // Précharger les images des pages suivantes.
  useEffect(() => {
    const from = narrow ? single : firstLeafOf(spread);
    leaves.slice(Math.max(0, from - 2), from + 6).forEach((l) => {
      if ((l.kind === "picture" || l.kind === "cover") && l.img)
        new Image().src = l.img;
    });
  }, [spread, single, narrow, leaves]);

  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else root.current?.requestFullscreen?.().catch(() => {});
  };

  // Tourner la page à la main : on attrape la feuille et elle suit le doigt ou la souris.
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    drag.current = {
      x0: e.clientX,
      y0: e.clientY,
      w: narrow ? box.width : box.width / 2,
      lx: e.clientX,
      lt: performance.now(),
      v: 0,
    };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x0;
    const dy = e.clientY - d.y0;
    if (!d.dir) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) {
        if (Math.abs(dy) > 12) drag.current = null;
        return;
      }
      const dir: 1 | -1 = dx < 0 ? 1 : -1;
      if (busy.current || !canGo(dir) || reduced()) {
        drag.current = null;
        return;
      }
      d.dir = dir;
      busy.current = true;
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        // Le pointeur a déjà disparu : la feuille suit quand même.
      }
      setFlip({ dir, drag: true });
    }
    const now = performance.now();
    d.v = (e.clientX - d.lx) / Math.max(1, now - d.lt);
    d.lx = e.clientX;
    d.lt = now;
    const dir = d.dir;
    const amount = Math.max(0, Math.min(1, (-dx * dir) / (d.w * 1.45)));
    paint(startP(dir) + (doneP(dir) - startP(dir)) * amount);
  };
  const release = (e: React.PointerEvent, click: boolean) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.dir) {
      const dir = d.dir;
      const s0 = startP(dir);
      const s1 = doneP(dir);
      const amount = Math.abs(prog.current - s0);
      // On lâche : la feuille finit de tourner si on l'a tirée assez loin, ou d'un geste vif.
      const commit = amount > 0.32 || -d.v * dir > 0.45;
      const left = commit ? 1 - amount : amount;
      animateTo(
        commit ? s1 : s0,
        Math.max(220, FLIP_MS * 0.75 * left),
        easeOut,
        () => endFlip(commit, dir),
      );
      return;
    }
    if (!click) return;
    const dx = e.clientX - d.x0;
    const dy = e.clientY - d.y0;
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) {
      // Un simple clic : à droite on avance, à gauche on recule.
      const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
      turn(e.clientX - box.left > box.width / 2 ? 1 : -1);
    }
  };

  // Ce qu'on voit pendant qu'une feuille tourne.
  const cur = spreads[spread] ?? spreads[0];
  const nxt = flip && !narrow ? (spreads[spread + flip.dir] ?? null) : null;
  const under =
    flip && nxt ? (flip.dir === 1 ? [cur[0], nxt[1]] : [nxt[0], cur[1]]) : cur;
  const singleUnder =
    flip && narrow && flip.dir === 1 ? leaves[single + 1] : leaves[single];
  const status = narrow
    ? `Page ${single + 1} sur ${leaves.length}`
    : spread === 0
      ? "Couverture"
      : spread === lastSpread
        ? "Fin"
        : `Pages ${spread * 2 - 1}–${spread * 2} sur ${leaves.length - 2}`;
  const pos = narrow ? single : spread;
  const max = narrow ? lastLeaf : lastSpread;
  const handlers = {
    onPointerDown,
    onPointerMove,
    onPointerUp: (e: React.PointerEvent) => release(e, true),
    onPointerCancel: (e: React.PointerEvent) => release(e, false),
  };

  // La liseuse s'ouvre dans le navigateur seulement (elle se pose sur toute la page).
  if (!mounted) return null;
  return createPortal(
    <div
      ref={root}
      className="br"
      role="dialog"
      aria-modal="true"
      aria-label={`Lire : ${p.title}`}
      tabIndex={-1}
      data-full={full}
    >
      <header className="br__bar">
        <div className="br__titles">
          <b>{p.title}</b>
          <span aria-live="polite">{status}</span>
        </div>
        <div className="br__tools">
          <Btn
            label={grid ? "Revenir au livre" : "Toutes les pages"}
            onClick={() => setGrid((g) => !g)}
          >
            {ico("M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z")}
          </Btn>
          <Btn
            label={full ? "Quitter le plein écran" : "Plein écran"}
            onClick={toggleFull}
          >
            {full
              ? ico("M9 4v5H4 M15 4v5h5 M9 20v-5H4 M15 20v-5h5")
              : ico("M4 9V4h5 M20 9V4h-5 M4 15v5h5 M20 15v5h-5")}
          </Btn>
          {p.pdf && (
            <a
              className="br__btn"
              href={p.pdf}
              aria-label="Télécharger le PDF"
              title="Télécharger le PDF"
            >
              {ico("M12 4v11 M7 10l5 5 5-5 M5 20h14")}
            </a>
          )}
          <Btn label="Fermer (Échap)" onClick={p.onClose}>
            {ico("M6 6l12 12 M18 6L6 18")}
          </Btn>
        </div>
      </header>

      {grid ? (
        <div className="br__grid" role="list">
          {leaves.map((l, i) => {
            const target = narrow ? i : spreadOfLeaf(i);
            const here = narrow ? i === single : target === spread;
            return (
              <button
                key={i}
                type="button"
                role="listitem"
                className="br__mini"
                data-here={here}
                onClick={() => go(target)}
                aria-label={
                  l.kind === "cover"
                    ? "Couverture"
                    : l.kind === "end"
                      ? "Fin"
                      : `Page ${l.n}`
                }
              >
                <Face leaf={l} side="single" />
                <span>
                  {l.kind === "cover"
                    ? "Couverture"
                    : l.kind === "end"
                      ? "Fin"
                      : l.n}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="br__stage">
          <Btn
            label="Page précédente"
            onClick={() => turn(-1)}
            disabled={atStart}
          >
            {ico("M15 5l-7 7 7 7")}
          </Btn>

          {narrow ? (
            <div className="br__single" {...handlers}>
              <div className="br__sheet">
                <Face leaf={singleUnder} side="single" />
                <i ref={castR} className="br__cast br__cast--r" />
              </div>
              {flip && (
                <Curl
                  geo={1}
                  single
                  front={flip.dir === 1 ? leaves[single] : leaves[single - 1]}
                  back="paper"
                  frontSide="single"
                  backSide="single"
                  paintRef={paintRef}
                />
              )}
            </div>
          ) : (
            <div
              className="br__book"
              data-closed={
                spread === 0 && !flip
                  ? "front"
                  : spread === lastSpread && !flip
                    ? "back"
                    : undefined
              }
              {...handlers}
            >
              <div className="br__half br__half--left">
                <Face leaf={under[0]} side="left" />
                <i ref={castL} className="br__cast br__cast--l" />
              </div>
              <div className="br__half br__half--right">
                <Face leaf={under[1]} side="right" />
                <i ref={castR} className="br__cast br__cast--r" />
              </div>
              <div className="br__gutter" aria-hidden="true" />
              {flip && nxt && (
                <Curl
                  geo={flip.dir}
                  single={false}
                  front={flip.dir === 1 ? cur[1] : cur[0]}
                  back={flip.dir === 1 ? nxt[0] : nxt[1]}
                  frontSide={flip.dir === 1 ? "right" : "left"}
                  backSide={flip.dir === 1 ? "left" : "right"}
                  paintRef={paintRef}
                />
              )}
            </div>
          )}

          <Btn label="Page suivante" onClick={() => turn(1)} disabled={atEnd}>
            {ico("M9 5l7 7-7 7")}
          </Btn>
        </div>
      )}

      {!grid && (
        <footer className="br__foot">
          <input
            type="range"
            className="br__range"
            min={0}
            max={max}
            value={pos}
            onChange={(e) => go(Number(e.target.value))}
            aria-label="Aller à une page"
            style={{ ["--p" as string]: `${(pos / Math.max(max, 1)) * 100}%` }}
          />
          <p className="br__hint">Tirez la page, ou ← → · Échap pour fermer</p>
        </footer>
      )}
    </div>,
    document.body,
  );
}

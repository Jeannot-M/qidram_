"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createStage, renderThumbnails, type Angle, type Stage, type View } from "./previz-stage";
import { buildTimeline, FPS, type Timeline } from "@/lib/wedding/previz-timeline";
import type { WeddingScene } from "@/lib/wedding/types";

export type PrevizPlan = () => Promise<{ ok: true; scenes: number } | { ok: false; reason: string }>;

type Props = {
  scenes: WeddingScene[];
  index: number;
  names: { a: string; b: string };
  places: { id: string; name: string }[];
  number: string;
  format: string;
  plan: PrevizPlan;
  /** Le plan est en train d’être écrit (demandé ici ou depuis le canvas). */
  planning: boolean;
  onScene: (index: number) => void;
  onClose: () => void;
  /** Demande la suppression d’une scène (absent : bouton caché). */
  onRemove?: (scene: number) => void;
};

const ANGLES: [Angle, string][] = [
  ["all", "Ensemble"],
  ["top", "Dessus"],
  ["front", "Face"],
  ["side", "Côté"],
];

/** Le premier format que ce navigateur sait enregistrer : MP4 d'abord, WebM sinon. */
function recordingType() {
  if (typeof MediaRecorder === "undefined") return undefined;
  const types = ["video/mp4;codecs=avc1.42E01F", "video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"];
  return types.find((t) => MediaRecorder.isTypeSupported(t));
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Ce qui décide de la maquette d’une scène : tant que ce texte ne change pas, on ne reconstruit rien. */
const sourceOf = (scene?: WeddingScene) => JSON.stringify([scene?.previz ?? null, scene?.shot ?? "", scene?.seconds ?? 30]);

function timelineOf(source: string) {
  const [previz, shot, seconds] = JSON.parse(source);
  return previz ? buildTimeline(previz, shot, seconds) : null;
}

/** Les miniatures de toutes les scènes, dessinées au fil de l’eau et gardées tant que la scène ne change pas. */
function useThumbnails(scenes: WeddingScene[], format: string) {
  const [images, setImages] = useState<Record<string, string>>({});
  const done = useRef(new Set<string>());
  const all = JSON.stringify(scenes.map(sourceOf));
  useEffect(() => {
    const todo = (JSON.parse(all) as string[]).flatMap((key) => {
      const timeline = done.current.has(key) ? null : timelineOf(key);
      return timeline ? [{ key, timeline }] : [];
    });
    if (!todo.length) return;
    return renderThumbnails(format, todo, (key, url) => {
      done.current.add(key);
      setImages((now) => ({ ...now, [key]: url }));
    });
  }, [all, format]);
  return images;
}

/** Le panneau du nœud Previz : une vignette par scène, prête ou non. */
export function PrevizGrid({ scenes, format, planning, onOpen }: { scenes: WeddingScene[]; format: string; planning: boolean; onOpen: (index: number) => void }) {
  const images = useThumbnails(scenes, format);
  return (
    <ol className="wx__pvgrid" data-planning={planning}>
      {scenes.map((s, i) => {
        const image = images[sourceOf(s)];
        return (
          <li key={i}>
            <button type="button" onClick={() => onOpen(i)} data-ready={!!s.previz}>
              <span className="pv__thumb">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {s.previz ? image && <img src={image} alt="" /> : <em aria-hidden="true">{planning ? "…" : "?"}</em>}
              </span>
              <b>Scène {i + 1}</b>
              <small>{planning ? "En cours" : s.previz ? "Prête" : "À écrire"}</small>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export default function PrevizPlayer({ scenes, index, names, places, number, format, plan, planning, onScene, onClose, onRemove }: Props) {
  const scene = scenes[index];
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  // La scène est relue à chaque mise à jour du studio : on ne reconstruit la maquette que si elle a changé.
  const source = sourceOf(scene);
  const timeline = useMemo(() => timelineOf(source), [source]);
  const images = useThumbnails(scenes, format);
  const [problem, setProblem] = useState("");
  const [listed, setListed] = useState(true);
  const [chain, setChain] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [recording, setRecording] = useState(false);
  // La vue choisie reste la même d’une scène à l’autre.
  const [view, setView] = useState<View>("free");

  useEffect(() => {
    root.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  // La scène choisie reste visible dans la liste.
  useEffect(() => {
    list.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [index, listed]);

  const makePlan = async () => {
    setProblem("");
    const done = await plan();
    if (!done.ok) setProblem(done.reason);
  };

  const go = (to: number) => onScene(Math.min(scenes.length - 1, Math.max(0, to)));
  const placeOf = (s?: WeddingScene) => places.find((p) => p.id === s?.place)?.name;
  const total = scenes.reduce((sum, s) => sum + (s.seconds || 0), 0);
  // En enchaînement, on passe à la prochaine scène qui a un plan.
  const onEnd = () => {
    const next = scenes.findIndex((s, i) => i > index && s.previz);
    if (chain && next >= 0) onScene(next);
  };

  return (
    <div className="pv" ref={root} role="dialog" aria-modal="true" aria-label={`Previz du film ${number}`} tabIndex={-1} onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <header className="pv__bar">
        <div className="pv__title">
          <strong>Previz · {number}</strong>
          <span>
            {scenes.length} scènes · {clock(total)}
          </span>
        </div>
        <button type="button" className="pv__btn" aria-expanded={listed} onClick={() => setListed(!listed)}>
          {listed ? "Masquer les scènes" : "Toutes les scènes"}
        </button>
        <button type="button" className="pv__btn" onClick={onClose}>
          Fermer
        </button>
      </header>

      <div className="pv__body" data-list={listed}>
        {listed && (
          <nav className="pv__list" aria-label="Toutes les scènes">
            <ol ref={list}>
              {scenes.map((s, i) => {
                const image = images[sourceOf(s)];
                return (
                  <li key={i}>
                    <button type="button" className="pv__item" aria-current={i === index ? "true" : undefined} onClick={() => go(i)} disabled={recording} title={placeOf(s)}>
                      <span className="pv__thumb">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {s.previz ? image && <img src={image} alt="" /> : <em aria-label="Plan à écrire">?</em>}
                      </span>
                      <span className="pv__name">
                        <b>Scène {i + 1}</b>
                        <span>
                          {clock(s.seconds || 0)}
                          {placeOf(s) && <i> · {placeOf(s)}</i>}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>
        )}

        <div className="pv__main">
          <div className="pv__now">
            <button type="button" className="pv__btn" onClick={() => go(index - 1)} disabled={recording || index === 0} aria-label="Scène précédente">
              ←
            </button>
            <div>
              <h2>
                Scène {index + 1} sur {scenes.length}
                {placeOf(scene) ? ` · ${placeOf(scene)}` : ""}
              </h2>
              {scene?.narration && <p>« {scene.narration} »</p>}
            </div>
            <button type="button" className="pv__btn" onClick={() => go(index + 1)} disabled={recording || index >= scenes.length - 1} aria-label="Scène suivante">
              →
            </button>
          </div>

          {timeline && scene ? (
            <Screen
              key={`${index}:${source}`}
              timeline={timeline}
              scene={scene}
              names={names}
              format={format}
              file={`${number}-scene-${String(index + 1).padStart(2, "0")}`}
              speed={speed}
              onSpeed={setSpeed}
              chain={chain}
              onChain={setChain}
              onEnd={onEnd}
              onRecording={setRecording}
              view={view}
              onView={setView}
            />
          ) : (
            <div className="pv__empty">
              <p>Cette scène n’a pas encore de plan de previz.</p>
              <button type="button" className="pv__btn pv__btn--main" onClick={makePlan} disabled={planning}>
                {planning ? "Claude écrit le plan… (une à deux minutes)" : "Écrire le plan de previz"}
              </button>
              <p className="pv__hint">Le plan de toutes les scènes du film est écrit en une fois.</p>
            </div>
          )}

          <footer className="pv__foot">
            {timeline && timeline.notes.length > 0 && <span>Mouvement ajouté : {timeline.notes.join(", ")}.</span>}
            {timeline && (
              <button type="button" className="pv__link" onClick={makePlan} disabled={planning || recording}>
                {planning ? "Claude réécrit le plan…" : "Refaire le plan de toutes les scènes"}
              </button>
            )}
            {onRemove && scenes.length > 1 && (
              <button type="button" className="pv__link" onClick={() => onRemove(index)} disabled={planning || recording}>
                Supprimer cette scène
              </button>
            )}
          </footer>
          {problem && (
            <p className="pv__problem" role="alert">
              {problem}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

type ScreenProps = {
  timeline: Timeline;
  scene: WeddingScene;
  names: { a: string; b: string };
  format: string;
  file: string;
  speed: number;
  onSpeed: (speed: number) => void;
  chain: boolean;
  onChain: (chain: boolean) => void;
  onEnd: () => void;
  onRecording: (recording: boolean) => void;
  view: View;
  onView: (view: View) => void;
};

function Screen({ timeline, scene, names, format, file, speed, onSpeed, chain, onChain, onEnd, onRecording, view, onView }: ScreenProps) {
  const { seconds } = timeline;
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [record, setRecord] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const stage = useRef<Stage | null>(null);
  const shown = useRef(view);
  const { a: nameA, b: nameB } = names;
  const head = useRef({ t: 0, playing: false, speed });
  // En enchaînement, la scène suivante démarre toute seule.
  const [chained] = useState(chain);
  // Les rappels du parent changent à chaque affichage : on les lit ici pour ne pas reconstruire la 3D.
  const parent = useRef({ onEnd, onRecording });
  useEffect(() => {
    parent.current = { onEnd, onRecording };
  });
  const before = useRef<View>(view);
  const take = useRef<{ recorder: MediaRecorder; elapsed: number; ending: boolean } | null>(null);

  const play = useCallback((on: boolean) => {
    head.current.playing = on;
    setPlaying(on);
  }, []);

  const seek = useCallback(
    (to: number) => {
      const t = Math.min(seconds, Math.max(0, to));
      head.current.t = t;
      setTime(t);
      stage.current?.render(t);
    },
    [seconds],
  );

  /** Monte le moteur 3D avec son écran, et le libère quand l'écran disparaît. */
  const mount = useCallback(
    (node: HTMLDivElement) => {
      let made: Stage;
      try {
        made = createStage(timeline, format, { a: nameA, b: nameB });
      } catch {
        setMessage("La 3D ne démarre pas sur cet appareil (WebGL indisponible).");
        return;
      }
      stage.current = made;
      node.appendChild(made.canvas);
      made.fit(node.clientWidth, node.clientHeight);
      made.render(0);
      made.setView(shown.current);
      const room = new ResizeObserver(() => made.fit(node.clientWidth, node.clientHeight));
      room.observe(node);
      // Lecture automatique, sauf si l'appareil demande moins d'animations.
      play(chained || !window.matchMedia("(prefers-reduced-motion: reduce)").matches);

      let last = performance.now();
      let frame = 0;
      const loop = (now: number) => {
        frame = requestAnimationFrame(loop);
        // Temps réel même si l’appareil dessine peu d’images ; au plus 1 s d’un coup (retour après une longue pause).
        const delta = Math.min(1, Math.max(0, (now - last) / 1000));
        last = now;
        const h = head.current;
        const rec = take.current;
        if (rec) {
          // En enregistrement : temps réel, image par image à 24 i/s.
          if (rec.recorder.state !== "recording") return;
          rec.elapsed += delta;
          const t = Math.min(seconds, Math.floor(rec.elapsed * FPS) / FPS);
          made.render(t);
          setTime(t);
          setRecord(Math.round((t / seconds) * 100));
          if (rec.elapsed >= seconds + 0.15 && !rec.ending) {
            rec.ending = true;
            rec.recorder.stop();
          }
          return;
        }
        if (!h.playing) return;
        h.t = Math.min(seconds, h.t + delta * h.speed);
        made.render(h.t);
        setTime(Math.floor(h.t * FPS) / FPS);
        if (h.t >= seconds) {
          play(false);
          parent.current.onEnd();
        }
      };
      frame = requestAnimationFrame(loop);

      // Une fenêtre cachée ne dessine plus : l'enregistrement attend qu'on revienne.
      const onVisibility = () => {
        const rec = take.current?.recorder;
        if (!rec) return;
        if (document.hidden && rec.state === "recording") rec.pause();
        else if (!document.hidden && rec.state === "paused") {
          last = performance.now();
          rec.resume();
        }
      };
      document.addEventListener("visibilitychange", onVisibility);

      return () => {
        cancelAnimationFrame(frame);
        room.disconnect();
        document.removeEventListener("visibilitychange", onVisibility);
        const rec = take.current;
        take.current = null;
        if (rec) {
          if (rec.recorder.state !== "inactive") rec.recorder.stop();
          parent.current.onRecording(false);
        }
        made.dispose();
        stage.current = null;
      };
    },
    [timeline, format, nameA, nameB, seconds, play, chained],
  );

  const toggle = () => {
    if (!head.current.playing && head.current.t >= seconds) seek(0);
    play(!head.current.playing);
  };

  const show = (next: View) => {
    shown.current = next;
    onView(next);
    stage.current?.setView(next);
  };

  const download = () => {
    const s = stage.current;
    const type = recordingType();
    if (!s || !type || !s.canvas.captureStream) {
      setMessage("Ce navigateur ne sait pas enregistrer de vidéo. Essayez avec Chrome.");
      return;
    }
    play(false);
    // On filme toujours avec la caméra du film, puis on revient à la vue choisie.
    before.current = shown.current;
    show("film");
    seek(0);
    setMessage("");
    const stream = s.canvas.captureStream(FPS);
    const chunks: Blob[] = [];
    const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8_000_000 });
    const current = { recorder, elapsed: 0, ending: false };
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      // Annulé, ou écran fermé en cours de route : rien n'est téléchargé.
      if (take.current !== current) return;
      take.current = null;
      setRecord(null);
      onRecording(false);
      show(before.current);
      if (!current.ending || !chunks.length) {
        setMessage("L’enregistrement s’est interrompu. Réessayez.");
        return;
      }
      const ext = type.startsWith("video/mp4") ? "mp4" : "webm";
      const url = URL.createObjectURL(new Blob(chunks, { type: type.split(";")[0] }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `${file}.${ext}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      setMessage(`${file}.${ext} est dans vos téléchargements.`);
    };
    take.current = current;
    setRecord(0);
    onRecording(true);
    recorder.start(1000);
  };

  const cancel = () => {
    const rec = take.current;
    take.current = null;
    if (rec && rec.recorder.state !== "inactive") rec.recorder.stop();
    setRecord(null);
    onRecording(false);
    show(before.current);
    seek(0);
  };

  const recording = record !== null;
  const beat = [...(scene.beats ?? [])].sort((p, q) => p.t - q.t).filter((b) => b.t <= time).pop();
  // Une réplique reste à l'écran le temps de la dire (au moins 3 secondes).
  const line = (scene.lines ?? []).find((l) => time >= l.t && time < l.t + Math.max(3, l.text.length / 12));

  return (
    <>
      <div className="pv__view" data-view={view}>
        <div
        className="pv__stage"
        ref={mount}
        data-view={view}
        onKeyDown={(e) => {
          if (recording) return;
          if (e.key === " ") {
            e.preventDefault();
            toggle();
          }
        }}
        tabIndex={0}
          aria-label="Maquette en mouvement. Espace pour lire ou mettre en pause."
        />
        {view === "free" && !recording && (
          <>
            <button type="button" className="pv__inset" onClick={() => show("film")} title="Agrandir la caméra du film">
              <span>Caméra du film</span>
            </button>
            <div className="pv__angles" role="group" aria-label="Point de vue">
              {ANGLES.map(([angle, text]) => (
                <button key={angle} type="button" onClick={() => stage.current?.look(angle)}>
                  {text}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      {/* La place des textes n’est gardée que si la scène en a. */}
      {!!(scene.lines?.length || scene.beats?.length) && (
      <div className="pv__captions" aria-live="off">
        <p className="pv__line">{line ? `${line.who === "a" ? names.a : names.b} : « ${line.text} »` : " "}</p>
        <p className="pv__beat">{beat ? beat.text : " "}</p>
      </div>
      )}
      <div className="pv__controls">
        <button type="button" className="pv__btn pv__btn--main pv__play" onClick={toggle} disabled={recording}>
          {playing ? "Pause" : "Lecture"}
        </button>
        <input
          type="range"
          className="pv__range"
          min={0}
          max={seconds}
          step={1 / FPS}
          value={time}
          disabled={recording}
          aria-label="Position dans la scène"
          aria-valuetext={`${Math.floor(time)} secondes sur ${seconds}`}
          onChange={(e) => {
            play(false);
            seek(Number(e.target.value));
          }}
        />
        <span className="pv__time">
          {clock(time)} / {clock(seconds)}
        </span>
        <label className="pv__speed">
          <span>Vitesse</span>
          <select
            value={speed}
            disabled={recording}
            onChange={(e) => {
              head.current.speed = Number(e.target.value);
              onSpeed(head.current.speed);
            }}
          >
            {[0.25, 0.5, 1, 1.5, 2].map((v) => (
              <option key={v} value={v}>
                × {String(v).replace(".", ",")}
              </option>
            ))}
          </select>
        </label>
        <div className="pv__views" role="group" aria-label="Vue">
          <button type="button" aria-pressed={view === "free"} onClick={() => show("free")} disabled={recording}>
            Vue 3D
          </button>
          <button type="button" aria-pressed={view === "film"} onClick={() => show("film")} disabled={recording}>
            Caméra du film
          </button>
        </div>
        <label className="pv__chain">
          <input type="checkbox" checked={chain} disabled={recording} onChange={(e) => onChain(e.target.checked)} />
          Enchaîner les scènes
        </label>
        {recording ? (
          <div className="pv__record">
            <progress max={100} value={record} aria-label="Enregistrement" />
            <span>Enregistrement {record} % · gardez la fenêtre ouverte</span>
            <button type="button" className="pv__btn" onClick={cancel}>
              Annuler
            </button>
          </div>
        ) : (
          <button type="button" className="pv__btn pv__download" onClick={download}>
            {recordingType()?.startsWith("video/mp4") ? "Télécharger en MP4" : "Télécharger la vidéo"}
          </button>
        )}
      </div>
      {message && (
        <p className="pv__message" role="status">
          {message}
        </p>
      )}
    </>
  );
}

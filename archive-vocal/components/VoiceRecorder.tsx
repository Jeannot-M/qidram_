"use client";

import { useEffect, useRef, useState } from "react";
import { VOICE_MAX_SECONDS, VOICE_MIN_SECONDS } from "@/lib/config";

export type Voice = { blob: Blob; url: string; seconds: number };

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

function Icon({ d }: { d: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const BARS = 24;

/** Barre d'outils sous le texte, dans le même cadre : parler, réécouter, effacer. */
export default function VoiceRecorder({
  voice,
  onVoice,
  onRecording,
  onText,
}: {
  voice: Voice | null;
  onVoice: (v: Voice | null) => void;
  onRecording: (on: boolean) => void;
  onText: (text: string) => void;
}) {
  const [state, setState] = useState<"idle" | "asking" | "recording">("idle");
  const [seconds, setSeconds] = useState(0);
  const [levels, setLevels] = useState<number[]>([]);
  const [writing, setWriting] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState("");
  const stopRef = useRef<((discard?: boolean) => void) | null>(null);
  const aliveRef = useRef(true);
  const jobRef = useRef<AbortController | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  // Libère le micro si la page est quittée pendant l'enregistrement.
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      stopRef.current?.(true);
      jobRef.current?.abort();
    };
  }, []);

  /** Le texte s'ajoute dans la zone ; si le service échoue, le vocal suffit. */
  async function transcribe(blob: Blob) {
    const job = new AbortController();
    jobRef.current = job;
    setWriting(true);
    try {
      const fd = new FormData();
      fd.set("voice", blob, "voice");
      const res = await fetch("/api/transcribe", { method: "POST", body: fd, signal: job.signal });
      if (res.ok) {
        const { text, unsure } = (await res.json()) as { text: string; unsure: boolean };
        if (job.signal.aborted) return;
        onText(text);
        if (unsure) setError("Le son n’était pas clair : relisez bien le texte. Votre vocal est gardé.");
      } else if (res.status === 422 && !job.signal.aborted) {
        setError("Nous n’avons pas bien entendu pour l’écrire. Votre vocal est gardé, ou recommencez plus près du micro.");
      }
    } catch {
      /* réseau coupé ou vocal effacé */
    } finally {
      if (jobRef.current === job) setWriting(false);
    }
  }

  async function start() {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Ce navigateur ne peut pas enregistrer. Écrivez votre histoire ci-dessous.");
      return;
    }
    setState("asking");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      const blocked = e instanceof DOMException && e.name === "NotAllowedError";
      setError(
        blocked
          ? "Le micro est bloqué. Autorisez-le dans votre navigateur, ou écrivez votre histoire."
          : "Micro introuvable. Écrivez votre histoire ci-dessous.",
      );
      setState("idle");
      return;
    }
    const release = () => stream.getTracks().forEach((t) => t.stop());
    if (!aliveRef.current) return release();

    let rec: MediaRecorder;
    try {
      const mimeType = ["audio/webm;codecs=opus", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
      // 32 kbit/s : clair pour la voix, environ 240 Ko par minute.
      rec = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32000 });
      rec.start(1000);
    } catch {
      release();
      setError("L'enregistrement n'a pas démarré. Écrivez votre histoire ci-dessous.");
      setState("idle");
      return;
    }

    const chunks: Blob[] = [];
    const startedAt = Date.now();
    const elapsed = () => Math.min(VOICE_MAX_SECONDS, Math.round((Date.now() - startedAt) / 1000));

    // Les barres suivent la voix : on voit que le micro entend.
    const ctx = new AudioContext();
    const meter = ctx.createAnalyser();
    ctx.createMediaStreamSource(stream).connect(meter);
    const wave = new Uint8Array(meter.fftSize);
    const timer = setInterval(() => {
      meter.getByteTimeDomainData(wave);
      const peak = wave.reduce((m, v) => Math.max(m, Math.abs(v - 128)), 0) / 128;
      setLevels((l) => [...l.slice(1 - BARS), Math.min(1, peak * 2)]);
      setSeconds(elapsed());
      if (Date.now() - startedAt >= VOICE_MAX_SECONDS * 1000) stop();
    }, 100);

    let discarded = false;
    const stop = (discard = false) => {
      discarded = discard;
      if (rec.state !== "inactive") rec.stop();
    };
    rec.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    rec.onstop = () => {
      const length = elapsed();
      clearInterval(timer);
      void ctx.close();
      release();
      stopRef.current = null;
      if (!aliveRef.current) return;
      setState("idle");
      onRecording(false);
      if (discarded) return;
      if (length < VOICE_MIN_SECONDS || chunks.length === 0) {
        setError("C’est trop court. Appuyez et racontez-nous un peu plus.");
        return;
      }
      const blob = new Blob(chunks, { type: rec.mimeType });
      onVoice({ blob, url: URL.createObjectURL(blob), seconds: length });
      void transcribe(blob);
    };
    stopRef.current = stop;
    setSeconds(0);
    setLevels([]);
    setState("recording");
    onRecording(true);
  }

  function erase() {
    jobRef.current?.abort();
    setWriting(false);
    setError("");
    audioRef.current?.pause();
    setPlaying(false);
    if (voice) URL.revokeObjectURL(voice.url);
    onVoice(null);
  }

  function toggle() {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) void el.play().catch(() => setError("Lecture impossible sur ce téléphone, mais votre vocal est bien gardé."));
    else el.pause();
  }

  return (
    <>
      <div className="voice">
        {state === "recording" ? (
          <>
            <button type="button" className="voice__icon" aria-label="Annuler le vocal" onClick={() => stopRef.current?.(true)}>
              <Icon d="M3.600 2.200 9 7.600l5.400-5.400 1.400 1.400L10.400 9l5.400 5.400-1.400 1.400L9 10.400l-5.400 5.400-1.400-1.400L7.600 9 2.200 3.600z" />
            </button>
            <span className="voice__bars" aria-hidden="true">
              {Array.from({ length: BARS }, (_, i) => (
                <i key={i} style={{ transform: `scaleY(${Math.max(0.1, levels[levels.length - BARS + i] ?? 0)})` }} />
              ))}
            </span>
            <span className="voice__time">{clock(seconds)}</span>
            <button type="button" className="voice__main is-on" onClick={() => stopRef.current?.()}>
              <Icon d="M4 4h10v10H4z" />
              Terminer
            </button>
          </>
        ) : voice ? (
          <>
            <audio ref={audioRef} src={voice.url} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
            <button type="button" className="voice__play" aria-label={playing ? "Pause" : "Écouter mon vocal"} onClick={toggle}>
              <Icon d={playing ? "M4 3h3.500v12H4zM10.500 3H14v12h-3.500z" : "M5 2.500v13l10.500-6.500z"} />
              Vocal <span className="voice__time">{clock(voice.seconds)}</span>
            </button>
            <button type="button" className="voice__erase" onClick={erase}>
              Effacer
            </button>
            {writing && <span className="voice__writing">On écrit…</span>}
          </>
        ) : (
          <button type="button" className="voice__main" onClick={start} disabled={state === "asking"}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect x="8.500" y="2" width="7" height="12.500" rx="3.500" fill="currentColor" />
              <path d="M5 11.500a7 7 0 0 0 14 0M12 18.500V22" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" />
            </svg>
            {state === "asking" ? "Autorisez le micro…" : "Parler"}
          </button>
        )}
      </div>
      <p className="sr-only" role="status">
        {state === "recording" ? "Enregistrement en cours" : writing ? "Transcription en cours" : voice ? "Vocal enregistré" : ""}
      </p>
      {error && (
        <p className="field-error voice__error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

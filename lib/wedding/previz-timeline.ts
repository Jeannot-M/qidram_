// La previz en mouvement, calculée comme Blender le fait dans mcp/previz-blender.mjs :
// mêmes clés d'animation, même courbe (Bézier « auto clamped »), mêmes règles de marche.
// Aucun dessin ici : ce fichier ne dépend pas du navigateur, il se vérifie contre Blender.

import { CAPS, HEIGHTS, withMotion } from "./previz-motion.mjs";
import type { Previz, Vec3 } from "./types";

export { CAPS, HEIGHTS };

export const FPS = 24;

/** Taille du rendu selon le format du film (comme RES dans le script Blender). */
export const RES: Record<string, [number, number]> = { "16:9": [1280, 720], "9:16": [720, 1280], "1:1": [960, 960] };

export const SQUASH = { stand: 1, sit: 0.62, crouch: 0.55, lie: 0.28 } as const;

/** Une valeur animée : des clés (image, valeur), jouées avec la courbe de Blender. */
export class Channel {
  private keys = new Map<number, number>();
  private baked?: { x: number; y: number; lx: number; ly: number; rx: number; ry: number }[];

  set(frame: number, value: number) {
    this.keys.set(frame, value);
    this.baked = undefined;
  }

  private bake() {
    const k = [...this.keys].sort((p, q) => p[0] - q[0]).map(([x, y]) => ({ x, y, lx: x, ly: y, rx: x, ry: y }));
    for (let i = 0; i < k.length; i++) {
      const p = k[i];
      const prev = k[i - 1];
      const next = k[i + 1];
      if (!prev && !next) continue;
      const p1 = prev ?? { x: 2 * p.x - next.x, y: 2 * p.y - next.y };
      const p3 = next ?? { x: 2 * p.x - prev.x, y: 2 * p.y - prev.y };
      const lenA = p.x - p1.x || 1;
      const lenB = p3.x - p.x || 1;
      const tx = (p3.x - p.x) / lenB + (p.x - p1.x) / lenA;
      const ty = (p3.y - p.y) / lenB + (p.y - p1.y) / lenA;
      const len = tx * 2.5614;
      if (!len) continue;
      p.lx = p.x - tx * (lenA / len);
      p.ly = p.y - ty * (lenA / len);
      p.rx = p.x + tx * (lenB / len);
      p.ry = p.y + ty * (lenB / len);
      // La première et la dernière clé sont à plat : le mouvement démarre et s'arrête en douceur.
      if (!prev || !next) {
        p.ly = p.ry = p.y;
        continue;
      }
      const d1 = prev.y - p.y;
      const d2 = next.y - p.y;
      if ((d1 <= 0 && d2 <= 0) || (d1 >= 0 && d2 >= 0)) {
        p.ly = p.ry = p.y;
        continue;
      }
      // La courbe ne dépasse jamais la clé voisine.
      let left = false;
      let right = false;
      if (d1 <= 0 ? prev.y > p.ly : prev.y < p.ly) {
        p.ly = prev.y;
        left = true;
      }
      if (d1 <= 0 ? next.y < p.ry : next.y > p.ry) {
        p.ry = next.y;
        right = true;
      }
      const hl = p.lx - p.x;
      const hr = p.rx - p.x;
      if (left) p.ry = p.y + ((p.y - p.ly) / -hl) * hr;
      else if (right) p.ly = p.y + ((p.ry - p.y) / hr) * hl;
    }
    this.baked = k;
    return k;
  }

  /** La valeur à une image (les images fractionnaires sont permises). */
  at(frame: number): number {
    const k = this.baked ?? this.bake();
    if (!k.length) return 0;
    if (frame <= k[0].x) return k[0].y;
    if (frame >= k[k.length - 1].x) return k[k.length - 1].y;
    let i = 0;
    while (frame > k[i + 1].x) i++;
    const a = k[i];
    const b = k[i + 1];
    const bez = (u: number, p0: number, p1: number, p2: number, p3: number) => {
      const v = 1 - u;
      return v * v * v * p0 + 3 * v * v * u * p1 + 3 * v * u * u * p2 + u * u * u * p3;
    };
    let lo = 0;
    let hi = 1;
    for (let n = 0; n < 32; n++) {
      const mid = (lo + hi) / 2;
      if (bez(mid, a.x, a.rx, b.lx, b.x) < frame) lo = mid;
      else hi = mid;
    }
    return bez((lo + hi) / 2, a.y, a.ry, b.ly, b.y);
  }
}

const vec = () => [new Channel(), new Channel(), new Channel()] as const;
type Vec = ReturnType<typeof vec>;
const put = (c: Vec, frame: number, v: readonly number[]) => c.forEach((ch, i) => ch.set(frame, v[i] ?? 0));
const get = (c: Vec, frame: number): Vec3 => [c[0].at(frame), c[1].at(frame), c[2].at(frame)];

export type Who = "a" | "b";
export type Timeline = {
  seconds: number;
  previz: Previz;
  /** Ce que la garantie de mouvement a ajouté au plan. */
  notes: string[];
  actors: { who: Who; at: (seconds: number) => { x: number; y: number; facing: number; squash: number } }[];
  camera: (seconds: number) => { at: Vec3; aim: Vec3; lens: number };
};

/* ------------------------------ un plan incomplet ne plante jamais ------------------------------ */

const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
const vec3 = (v: unknown, fallback: Vec3): Vec3 => (Array.isArray(v) ? [num(v[0], fallback[0]), num(v[1], fallback[1]), num(v[2], fallback[2])] : fallback);
const vec2 = (v: unknown): [number, number] => (Array.isArray(v) ? [num(v[0], 0), num(v[1], 0)] : [0, 0]);
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === "object") : []);
const poseOf = (v: unknown) => (typeof v === "string" && v in SQUASH ? (v as keyof typeof SQUASH) : undefined);

/** Remet un plan d'aplomb : les valeurs manquantes prennent une valeur sûre, les éléments illisibles sont ignorés. */
export function cleanPreviz(raw: unknown): Previz {
  const p = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const cam = (p.camera && typeof p.camera === "object" ? p.camera : {}) as Record<string, unknown>;
  const at = vec3(cam.at, [0, -6, 1.6]);
  const aim = vec3(cam.aim, [0, 0, 1]);
  const lens = Math.min(200, Math.max(10, num(cam.lens, 35)));
  const end = cam.end && typeof cam.end === "object" ? (cam.end as Record<string, unknown>) : undefined;
  const keys = list(cam.keys)
    .filter((k) => Array.isArray(k.at))
    .map((k) => ({
      t: num(k.t, 0),
      at: vec3(k.at, at),
      aim: Array.isArray(k.aim) ? vec3(k.aim, aim) : undefined,
      lens: num(k.lens, 0) || undefined,
    }));
  return {
    set: list(p.set)
      .filter((s) => Array.isArray(s.size))
      .map((s) => ({ name: String(s.name ?? "décor"), size: vec3(s.size, [1, 1, 1]), at: vec2(s.at), rot: num(s.rot, 0), z: num(s.z, 0) })),
    cast: list(p.cast)
      .filter((c) => c.who === "a" || c.who === "b")
      .filter((c, i, all) => all.findIndex((o) => o.who === c.who) === i)
      .map((c) => ({
        who: c.who as Who,
        at: vec2(c.at),
        facing: num(c.facing, 0),
        pose: poseOf(c.pose),
        moves: list(c.moves).map((m) => ({
          t: num(m.t, 0),
          at: Array.isArray(m.at) ? vec2(m.at) : undefined,
          facing: typeof m.facing === "number" && Number.isFinite(m.facing) ? m.facing : undefined,
          pose: poseOf(m.pose),
        })),
      })),
    props: list(p.props)
      .filter((x) => Array.isArray(x.size))
      .map((x) => ({
        name: String(x.name ?? "objet"),
        colour: String(x.colour ?? ""),
        size: vec3(x.size, [0.2, 0.2, 0.2]),
        holder: x.holder === "a" || x.holder === "b" ? (x.holder as Who) : undefined,
        at: Array.isArray(x.at) ? vec3(x.at, [0, 0, 0.8]) : undefined,
      })),
    camera: {
      lens,
      at,
      aim,
      end: end && Array.isArray(end.at) ? { at: vec3(end.at, at), aim: Array.isArray(end.aim) ? vec3(end.aim, aim) : undefined, lens: num(end.lens, 0) || undefined } : undefined,
      keys: keys.length ? keys : undefined,
    },
  };
}

/* ------------------------------ la ligne du temps ------------------------------ */

export function buildTimeline(raw: unknown, shot: string | undefined, length: number): Timeline {
  const seconds = Math.min(60, Math.max(2, Math.round(num(length, 30))));
  const { previz, notes } = withMotion(cleanPreviz(raw), shot, seconds);
  // Comme sec() dans Blender : l'image 1 correspond à 0 seconde.
  const sec = (t: number) => Math.round(t * FPS) + 1;
  const frameAt = (t: number) => Math.min(seconds, Math.max(0, t)) * FPS + 1;
  const clamp = (t: number) => Math.min(Math.max(t, 0), seconds);

  const actors = previz.cast.map((c) => {
    const x = new Channel();
    const y = new Channel();
    const rot = new Channel();
    const squash = new Channel();
    const first = sec(0);
    x.set(first, c.at[0]);
    y.set(first, c.at[1]);
    rot.set(first, c.facing);
    squash.set(first, SQUASH[c.pose ?? "stand"]);
    const last = { at: c.at, facing: c.facing, pose: c.pose ?? ("stand" as keyof typeof SQUASH), t: 0 };
    for (const mv of [...(c.moves ?? [])].sort((p, q) => p.t - q.t)) {
      const t = clamp(mv.t);
      if (mv.at) {
        const dx = mv.at[0] - last.at[0];
        const dy = mv.at[1] - last.at[1];
        const d = Math.hypot(dx, dy);
        // Une vraie marche : la personne se tourne d'abord vers où elle va.
        if (mv.facing === undefined && d > 0.8 && d / Math.max(t - last.t, 0.1) > 0.5) {
          const turn = (Math.atan2(dx, -dy) * 180) / Math.PI;
          rot.set(sec(Math.min(last.t + 0.4, t)), turn);
          last.facing = turn;
        }
        last.at = mv.at;
      }
      if (mv.facing !== undefined) last.facing = mv.facing;
      last.t = t;
      if (mv.pose) last.pose = mv.pose;
      x.set(sec(t), last.at[0]);
      y.set(sec(t), last.at[1]);
      rot.set(sec(t), last.facing);
      squash.set(sec(t), SQUASH[last.pose]);
    }
    return {
      who: c.who,
      at: (s: number) => {
        const f = frameAt(s);
        return { x: x.at(f), y: y.at(f), facing: rot.at(f), squash: squash.at(f) };
      },
    };
  });

  const cam = previz.camera;
  const eye = vec();
  const aim = vec();
  const lens = new Channel();
  put(eye, sec(0), cam.at);
  put(aim, sec(0), cam.aim);
  lens.set(sec(0), cam.lens);
  const keys = [...(cam.keys ?? [])].sort((p, q) => p.t - q.t);
  let prev = { at: cam.at, aim: cam.aim, lens: cam.lens };
  for (const k of keys) {
    const t = clamp(k.t);
    prev = { at: k.at, aim: k.aim ?? prev.aim, lens: k.lens || prev.lens };
    put(eye, sec(t), prev.at);
    put(aim, sec(t), prev.aim);
    lens.set(sec(t), prev.lens);
  }
  if (!keys.length && cam.end) {
    put(eye, sec(seconds), cam.end.at);
    put(aim, sec(seconds), cam.end.aim ?? cam.aim);
    lens.set(sec(seconds), cam.end.lens || cam.lens);
  }

  return {
    seconds,
    previz,
    notes,
    actors,
    camera: (s) => {
      const f = frameAt(s);
      return { at: get(eye, f), aim: get(aim, f), lens: lens.at(f) };
    },
  };
}

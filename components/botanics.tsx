/*
 * Fleurs du projet Invita, reprises ici (dessinées en code, aucune image).
 * Botanics: hand-tuned, parametric SVG flowers.
 *
 * Every element is drawn in code (no image files), so it is crisp at any
 * size, weighs almost nothing and recolours instantly with the palette:
 * all colours are CSS variables set by the invitation theme.
 */
import { useId, type ReactNode } from "react";
export type FlowerStyle = "roses" | "pivoines" | "champetre" | "eucalyptus" | "tropical" | "protea" | "bougainvillier" | "frangipanier" | "aucune";

/* ----------------------------------------------------------------- utils */

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r2 = (n: number) => Math.round(n * 100) / 100;

function quad(p0: [number, number], c: [number, number], p1: [number, number], t: number): [number, number] {
  const u = 1 - t;
  return [u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]];
}
function quadAngle(p0: [number, number], c: [number, number], p1: [number, number], t: number) {
  const dx = 2 * (1 - t) * (c[0] - p0[0]) + 2 * t * (p1[0] - c[0]);
  const dy = 2 * (1 - t) * (c[1] - p0[1]) + 2 * t * (p1[1] - c[1]);
  return (Math.atan2(dy, dx) * 180) / Math.PI + 90;
}

const C = {
  bloom: "var(--i-bloom)",
  bloom2: "var(--i-bloom2)",
  bloom3: "var(--i-bloom3)",
  leaf: "var(--i-leaf)",
  leaf2: "var(--i-leaf2)",
  foil: "var(--i-foil)",
  accent: "var(--i-accent)",
  ink: "var(--i-ink)",
  bg: "var(--i-bg)",
};

type Defs = { petal: string; petalDeep: string; leaf: string; foil: string };

function GradientDefs({ ids }: { ids: Defs }) {
  return (
    <defs>
      <radialGradient id={ids.petal} cx="50%" cy="50%" r="60%">
        <stop offset="0%" style={{ stopColor: C.bloom2 }} />
        <stop offset="70%" style={{ stopColor: C.bloom }} />
        <stop offset="100%" style={{ stopColor: C.bloom3 }} />
      </radialGradient>
      <radialGradient id={ids.petalDeep} cx="50%" cy="50%" r="55%">
        <stop offset="0%" style={{ stopColor: C.ink, stopOpacity: 0.35 }} />
        <stop offset="35%" style={{ stopColor: C.bloom2 }} />
        <stop offset="100%" style={{ stopColor: C.bloom }} />
      </radialGradient>
      <linearGradient id={ids.leaf} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" style={{ stopColor: C.leaf }} />
        <stop offset="100%" style={{ stopColor: C.leaf2 }} />
      </linearGradient>
      <linearGradient id={ids.foil} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" style={{ stopColor: C.foil }} />
        <stop offset="50%" style={{ stopColor: C.bloom3 }} />
        <stop offset="100%" style={{ stopColor: C.foil }} />
      </linearGradient>
    </defs>
  );
}

/* --------------------------------------------------------------- flowers */

function Rose({ r, seed, ids }: { r: number; seed: number; ids: Defs }) {
  const rand = rng(seed);
  const layers: ReactNode[] = [];
  const nL = 4;
  for (let L = 0; L < nL; L++) {
    const rr = r * (1 - L * 0.2);
    const count = L === 0 ? 6 : 5;
    const off = rand() * 72 + L * 31;
    const w = rr * (0.78 - L * 0.06);
    const d = `M0 0 C${r2(w)} ${r2(-rr * 0.12)} ${r2(w * 1.08)} ${r2(-rr * 0.92)} 0 ${r2(-rr)} C${r2(-w * 1.08)} ${r2(-rr * 0.92)} ${r2(-w)} ${r2(-rr * 0.12)} 0 0Z`;
    for (let i = 0; i < count; i++) {
      const a = off + (360 / count) * i;
      layers.push(
        <g key={`${L}-${i}`} transform={`rotate(${r2(a)})`}>
          <path d={d} fill={`url(#${ids.petal})`} stroke={C.bloom2} strokeOpacity={0.75} strokeWidth={0.8} />
          <path
            d={`M${r2(-w * 0.55)} ${r2(-rr * 0.82)} Q0 ${r2(-rr * 1.03)} ${r2(w * 0.55)} ${r2(-rr * 0.82)}`}
            fill="none"
            stroke={C.bloom3}
            strokeOpacity={0.8}
            strokeWidth={1}
          />
        </g>,
      );
    }
  }
  // spiral heart
  const sp: string[] = [];
  let rad = r * 0.32;
  let ang = rand() * 360;
  for (let k = 0; k < 5; k++) {
    const a0 = (ang * Math.PI) / 180;
    const a1 = ((ang + 200) * Math.PI) / 180;
    sp.push(
      `M${r2(Math.cos(a0) * rad)} ${r2(Math.sin(a0) * rad)} A${r2(rad)} ${r2(rad)} 0 0 1 ${r2(Math.cos(a1) * rad * 0.8)} ${r2(Math.sin(a1) * rad * 0.8)}`,
    );
    rad *= 0.72;
    ang += 130;
  }
  return (
    <g>
      {layers}
      <circle r={r * 0.34} fill={`url(#${ids.petalDeep})`} />
      <path d={sp.join(" ")} fill="none" stroke={C.bloom2} strokeWidth={1.3} strokeLinecap="round" />
      <path d={sp.join(" ")} fill="none" stroke={C.ink} strokeOpacity={0.18} strokeWidth={0.6} strokeLinecap="round" />
    </g>
  );
}

function Peony({ r, seed, ids }: { r: number; seed: number; ids: Defs }) {
  const rand = rng(seed);
  const out: ReactNode[] = [];
  const nL = 5;
  for (let L = 0; L < nL; L++) {
    const rr = r * (1 - L * 0.17);
    const count = 9 - L;
    const off = rand() * 40 + L * 17;
    const w = rr * 0.5;
    const notch = rr * (0.86 + rand() * 0.05);
    const d = `M0 0 C${r2(w * 1.1)} ${r2(-rr * 0.2)} ${r2(w * 1.25)} ${r2(-rr * 0.85)} ${r2(w * 0.45)} ${r2(-rr)} Q${r2(w * 0.2)} ${r2(-rr * 1.02)} 0 ${r2(-notch)} Q${r2(-w * 0.2)} ${r2(-rr * 1.02)} ${r2(-w * 0.45)} ${r2(-rr)} C${r2(-w * 1.25)} ${r2(-rr * 0.85)} ${r2(-w * 1.1)} ${r2(-rr * 0.2)} 0 0Z`;
    for (let i = 0; i < count; i++) {
      const a = off + (360 / count) * i + (rand() - 0.5) * 10;
      out.push(
        <path
          key={`${L}-${i}`}
          d={d}
          transform={`rotate(${r2(a)}) scale(${r2(0.92 + rand() * 0.16)})`}
          fill={`url(#${ids.petal})`}
          stroke={C.bloom2}
          strokeOpacity={0.5}
          strokeWidth={0.6}
        />,
      );
    }
  }
  const dots: ReactNode[] = [];
  for (let i = 0; i < 14; i++) {
    const a = rand() * Math.PI * 2;
    const d = rand() * r * 0.16;
    dots.push(<circle key={i} cx={r2(Math.cos(a) * d)} cy={r2(Math.sin(a) * d)} r={r2(r * 0.025 + rand() * r * 0.02)} fill={C.foil} />);
  }
  return (
    <g>
      {out}
      <circle r={r * 0.2} fill={`url(#${ids.petalDeep})`} />
      {dots}
    </g>
  );
}

function Daisy({ r, seed }: { r: number; seed: number }) {
  const rand = rng(seed);
  const n = 12 + Math.floor(rand() * 4);
  const petals: ReactNode[] = [];
  for (let i = 0; i < n; i++) {
    const a = (360 / n) * i + rand() * 6;
    petals.push(
      <ellipse key={i} cx={0} cy={-r * 0.55} rx={r * 0.16} ry={r * 0.48} transform={`rotate(${r2(a)})`} fill={C.bloom3} stroke={C.bloom2} strokeWidth={0.6} strokeOpacity={0.7} />,
    );
  }
  return (
    <g>
      {petals}
      <circle r={r * 0.24} fill={C.foil} />
      <circle r={r * 0.24} fill="none" stroke={C.ink} strokeOpacity={0.25} strokeDasharray="1 2" />
    </g>
  );
}

function Hibiscus({ r, seed, ids }: { r: number; seed: number; ids: Defs }) {
  const rand = rng(seed);
  const petals: ReactNode[] = [];
  const off = rand() * 72;
  for (let i = 0; i < 5; i++) {
    const a = off + i * 72;
    const w = r * 0.62;
    const d = `M0 0 C${r2(w)} ${r2(-r * 0.2)} ${r2(w * 1.15)} ${r2(-r * 0.8)} ${r2(w * 0.3)} ${r2(-r)} Q0 ${r2(-r * 1.08)} ${r2(-w * 0.3)} ${r2(-r)} C${r2(-w * 1.15)} ${r2(-r * 0.8)} ${r2(-w)} ${r2(-r * 0.2)} 0 0Z`;
    petals.push(
      <g key={i} transform={`rotate(${r2(a)})`}>
        <path d={d} fill={`url(#${ids.petalDeep})`} stroke={C.bloom2} strokeWidth={0.8} />
        {[-0.3, 0, 0.3].map((k) => (
          <path key={k} d={`M0 ${r2(-r * 0.15)} Q${r2(w * k * 0.6)} ${r2(-r * 0.5)} ${r2(w * k)} ${r2(-r * 0.9)}`} fill="none" stroke={C.ink} strokeOpacity={0.15} strokeWidth={0.7} />
        ))}
      </g>,
    );
  }
  const sa = off + 36 + 180;
  return (
    <g>
      {petals}
      <g transform={`rotate(${r2(sa)})`}>
        <path d={`M0 0 Q${r2(r * 0.08)} ${r2(-r * 0.5)} 0 ${r2(-r * 1.15)}`} stroke={C.bloom2} strokeWidth={r * 0.05} fill="none" strokeLinecap="round" />
        {Array.from({ length: 7 }).map((_, i) => (
          <circle key={i} cx={r2((rand() - 0.5) * r * 0.18)} cy={r2(-r * (0.85 + rand() * 0.35))} r={r * 0.035} fill={C.foil} />
        ))}
      </g>
    </g>
  );
}

/* King protea: a crown of pointed bracts around a soft, silky dome. */
function Protea({ r, seed, ids }: { r: number; seed: number; ids: Defs }) {
  const rand = rng(seed);
  const ring = (n: number, l: number, w: number, off: number, deep: boolean, k: string) =>
    Array.from({ length: n }).map((_, i) => {
      const a = off + (360 / n) * i + (rand() - 0.5) * 8;
      const ll = l * (0.9 + rand() * 0.2);
      return (
        <path
          key={`${k}${i}`}
          d={`M0 0 C${r2(w)} ${r2(-ll * 0.3)} ${r2(w * 0.55)} ${r2(-ll * 0.85)} 0 ${r2(-ll)} C${r2(-w * 0.55)} ${r2(-ll * 0.85)} ${r2(-w)} ${r2(-ll * 0.3)} 0 0Z`}
          transform={`rotate(${r2(a)})`}
          fill={deep ? `url(#${ids.petalDeep})` : `url(#${ids.petal})`}
          stroke={C.bloom2}
          strokeWidth={0.7}
        />
      );
    });
  const hairs: ReactNode[] = [];
  for (let i = 0; i < 46; i++) {
    const a = rand() * Math.PI * 2;
    const d = Math.sqrt(rand()) * r * 0.36;
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d;
    hairs.push(<path key={i} d={`M${r2(x)} ${r2(y)} l${r2(Math.cos(a) * r * 0.07)} ${r2(Math.sin(a) * r * 0.07)}`} stroke={i % 3 ? C.bloom2 : C.foil} strokeWidth={0.8} strokeLinecap="round" />);
  }
  return (
    <g>
      {ring(13, r * 1.05, r * 0.2, rand() * 30, true, "o")}
      {ring(10, r * 0.78, r * 0.2, rand() * 30, false, "i")}
      <circle r={r * 0.4} fill={C.bloom3} stroke={C.bloom2} strokeWidth={0.8} />
      {hairs}
      <circle r={r * 0.12} fill={C.bloom2} opacity={0.6} />
    </g>
  );
}

/* Bougainvillea: clusters of papery bracts in threes, each with a tiny white flower. */
function Bougainvillea({ r, seed, ids }: { r: number; seed: number; ids: Defs }) {
  const rand = rng(seed);
  const trios: ReactNode[] = [];
  const n = 6;
  for (let t = 0; t < n; t++) {
    const a = (t / n) * Math.PI * 2 + rand() * 0.6;
    const d = t === 0 ? 0 : r * (0.5 + rand() * 0.25);
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d;
    const s = r * (t === 0 ? 0.5 : 0.4 + rand() * 0.1);
    const rot = rand() * 120;
    trios.push(
      <g key={t} transform={`translate(${r2(x)} ${r2(y)}) rotate(${r2(rot)})`}>
        {[0, 120, 240].map((b) => (
          <path
            key={b}
            d={`M0 0 C${r2(s * 0.75)} ${r2(-s * 0.2)} ${r2(s * 0.7)} ${r2(-s * 0.95)} 0 ${r2(-s * 1.05)} C${r2(-s * 0.7)} ${r2(-s * 0.95)} ${r2(-s * 0.75)} ${r2(-s * 0.2)} 0 0Z`}
            transform={`rotate(${b})`}
            fill={`url(#${ids.petalDeep})`}
            stroke={C.bloom2}
            strokeWidth={0.6}
          />
        ))}
        {[0, 120, 240].map((b) => (
          <path key={`v${b}`} d={`M0 0 L0 ${r2(-s * 0.8)}`} transform={`rotate(${b})`} stroke={C.ink} strokeOpacity={0.14} strokeWidth={0.6} />
        ))}
        <circle r={s * 0.13} fill="#fff" />
        <circle r={s * 0.05} fill={C.foil} />
      </g>,
    );
  }
  return <g>{trios}</g>;
}

/* Frangipani: five waxy petals turning like a pinwheel, a warm golden heart. */
function Frangipani({ r, seed, ids }: { r: number; seed: number; ids: Defs }) {
  const rand = rng(seed);
  const off = rand() * 72;
  return (
    <g>
      {Array.from({ length: 5 }).map((_, i) => (
        <g key={i} transform={`rotate(${r2(off + i * 72)})`}>
          <path
            d={`M0 0 C${r2(r * 0.15)} ${r2(-r * 0.3)} ${r2(r * 0.62)} ${r2(-r * 0.55)} ${r2(r * 0.5)} ${r2(-r * 0.92)} C${r2(r * 0.38)} ${r2(-r * 1.12)} ${r2(-r * 0.12)} ${r2(-r * 1.02)} ${r2(-r * 0.16)} ${r2(-r * 0.62)} C${r2(-r * 0.18)} ${r2(-r * 0.36)} ${r2(-r * 0.08)} ${r2(-r * 0.12)} 0 0Z`}
            fill={C.bloom3}
            stroke={C.bloom2}
            strokeWidth={0.7}
          />
          <path d={`M0 0 C${r2(r * 0.1)} ${r2(-r * 0.2)} ${r2(r * 0.22)} ${r2(-r * 0.32)} ${r2(r * 0.18)} ${r2(-r * 0.48)} C${r2(r * 0.04)} ${r2(-r * 0.42)} ${r2(-r * 0.06)} ${r2(-r * 0.28)} 0 0Z`} fill={`url(#${ids.foil})`} opacity={0.85} />
        </g>
      ))}
      <circle r={r * 0.09} fill={C.foil} />
    </g>
  );
}

function Bud({ s, ids }: { s: number; ids: Defs }) {
  return (
    <g>
      <path d={`M0 0 L0 ${r2(s * 1.4)}`} stroke={C.leaf} strokeWidth={s * 0.06} strokeLinecap="round" />
      <path d={`M0 0 C${r2(s * 0.62)} ${r2(-s * 0.3)} ${r2(s * 0.48)} ${r2(-s * 0.95)} 0 ${r2(-s * 1.12)} C${r2(-s * 0.48)} ${r2(-s * 0.95)} ${r2(-s * 0.62)} ${r2(-s * 0.3)} 0 0Z`} fill={`url(#${ids.petal})`} stroke={C.bloom2} strokeWidth={0.7} />
      <path d={`M${r2(-s * 0.05)} ${r2(-s * 1.08)} C${r2(s * 0.5)} ${r2(-s * 0.7)} ${r2(s * 0.4)} ${r2(-s * 0.2)} ${r2(s * 0.1)} 0`} fill="none" stroke={C.bloom2} strokeWidth={0.9} />
      {[-1, 1].map((k) => (
        <path key={k} d={`M0 ${r2(s * 0.05)} C${r2(k * s * 0.35)} ${r2(-s * 0.05)} ${r2(k * s * 0.42)} ${r2(-s * 0.4)} ${r2(k * s * 0.18)} ${r2(-s * 0.62)} C${r2(k * s * 0.22)} ${r2(-s * 0.3)} ${r2(k * s * 0.1)} ${r2(-s * 0.08)} 0 ${r2(s * 0.05)}Z`} fill={C.leaf} />
      ))}
    </g>
  );
}

/* --------------------------------------------------------------- foliage */

function Leaf({ l, w, ids, cuts = false }: { l: number; w: number; ids: Defs; cuts?: boolean }) {
  const d = `M0 0 C${r2(w)} ${r2(-l * 0.25)} ${r2(w * 0.95)} ${r2(-l * 0.72)} 0 ${r2(-l)} C${r2(-w * 0.95)} ${r2(-l * 0.72)} ${r2(-w)} ${r2(-l * 0.25)} 0 0Z`;
  return (
    <g>
      <path d={d} fill={`url(#${ids.leaf})`} />
      <path d={`M0 ${r2(l * 0.05)} Q${r2(w * 0.08)} ${r2(-l * 0.5)} 0 ${r2(-l * 0.96)}`} fill="none" stroke={C.leaf} strokeOpacity={0.9} strokeWidth={Math.max(0.6, w * 0.05)} />
      {[0.25, 0.42, 0.58, 0.74].map((t) =>
        [-1, 1].map((k) => (
          <path key={`${t}${k}`} d={`M0 ${r2(-l * t)} Q${r2(k * w * 0.35)} ${r2(-l * (t + 0.04))} ${r2(k * w * 0.7)} ${r2(-l * (t + 0.12))}`} fill="none" stroke={cuts ? C.bg : C.leaf} strokeOpacity={cuts ? 1 : 0.45} strokeWidth={cuts ? Math.max(1.4, w * 0.09) : 0.5} strokeLinecap="round" />
        )),
      )}
    </g>
  );
}

function Branch({
  len,
  bend,
  kind,
  seed,
  ids,
}: {
  len: number;
  bend: number;
  kind: "eucalyptus" | "fern" | "olive" | "lavender" | "wheat" | "palm" | "gypso" | "berries";
  seed: number;
  ids: Defs;
}) {
  const rand = rng(seed);
  const p0: [number, number] = [0, 0];
  const p1: [number, number] = [bend * len * 0.35, -len];
  const c: [number, number] = [bend * len * 0.45, -len * 0.5];
  const stem = `M0 0 Q${r2(c[0])} ${r2(c[1])} ${r2(p1[0])} ${r2(p1[1])}`;
  const parts: ReactNode[] = [];

  if (kind === "eucalyptus") {
    const n = 9;
    for (let i = 0; i < n; i++) {
      const t = 0.12 + (i / n) * 0.88;
      const [x, y] = quad(p0, c, p1, t);
      const a = quadAngle(p0, c, p1, t);
      const side = i % 2 ? 1 : -1;
      const s = len * (0.11 - t * 0.05);
      parts.push(
        <g key={i} transform={`translate(${r2(x)} ${r2(y)}) rotate(${r2(a + side * 62)})`}>
          <ellipse cx={0} cy={-s * 0.9} rx={s * 0.82} ry={s * 0.92} fill={C.leaf2} stroke={C.leaf} strokeWidth={0.7} opacity={0.9 + rand() * 0.1} />
          <path d={`M0 0 L0 ${r2(-s * 1.4)}`} stroke={C.leaf} strokeWidth={0.5} opacity={0.6} />
        </g>,
      );
    }
  } else if (kind === "fern" || kind === "olive") {
    const n = kind === "fern" ? 16 : 10;
    for (let i = 0; i < n; i++) {
      const t = 0.1 + (i / n) * 0.9;
      const [x, y] = quad(p0, c, p1, t);
      const a = quadAngle(p0, c, p1, t);
      const side = i % 2 ? 1 : -1;
      const l = kind === "fern" ? len * (0.2 - t * 0.13) : len * 0.17;
      const w = kind === "fern" ? l * 0.22 : l * 0.26;
      parts.push(
        <g key={i} transform={`translate(${r2(x)} ${r2(y)}) rotate(${r2(a + side * (kind === "fern" ? 58 : 38))})`}>
          <Leaf l={l} w={w} ids={ids} />
        </g>,
      );
    }
    if (kind === "olive") {
      for (let i = 0; i < 3; i++) {
        const [x, y] = quad(p0, c, p1, 0.3 + i * 0.22);
        parts.push(<ellipse key={`o${i}`} cx={r2(x + 6)} cy={r2(y)} rx={len * 0.03} ry={len * 0.04} fill={C.ink} opacity={0.55} />);
      }
    }
  } else if (kind === "lavender") {
    for (let i = 0; i < 16; i++) {
      const t = 0.5 + (i / 16) * 0.5;
      const [x, y] = quad(p0, c, p1, t);
      const side = i % 2 ? 1 : -1;
      parts.push(<ellipse key={i} cx={r2(x + side * len * 0.018)} cy={r2(y)} rx={len * 0.022} ry={len * 0.032} fill={C.bloom2} stroke={C.accent} strokeOpacity={0.35} strokeWidth={0.5} />);
    }
  } else if (kind === "wheat") {
    for (let i = 0; i < 12; i++) {
      const t = 0.55 + (i / 12) * 0.45;
      const [x, y] = quad(p0, c, p1, t);
      const a = quadAngle(p0, c, p1, t);
      const side = i % 2 ? 1 : -1;
      parts.push(
        <g key={i} transform={`translate(${r2(x)} ${r2(y)}) rotate(${r2(a + side * 25)})`}>
          <ellipse cx={0} cy={-len * 0.035} rx={len * 0.018} ry={len * 0.04} fill={C.foil} />
          <path d={`M0 ${r2(-len * 0.07)} L0 ${r2(-len * 0.14)}`} stroke={C.foil} strokeWidth={0.5} />
        </g>,
      );
    }
  } else if (kind === "palm") {
    const n = 22;
    for (let i = 0; i < n; i++) {
      const t = 0.08 + (i / n) * 0.92;
      const [x, y] = quad(p0, c, p1, t);
      const a = quadAngle(p0, c, p1, t);
      const l = len * (0.42 - t * 0.28);
      for (const side of [-1, 1]) {
        parts.push(
          <g key={`${i}${side}`} transform={`translate(${r2(x)} ${r2(y)}) rotate(${r2(a + side * (48 + t * 20))})`}>
            <path d={`M0 0 Q${r2(side * l * 0.12)} ${r2(-l * 0.55)} ${r2(side * l * 0.05)} ${r2(-l)} Q${r2(-side * l * 0.02)} ${r2(-l * 0.5)} 0 0Z`} fill={`url(#${ids.leaf})`} />
          </g>,
        );
      }
    }
  } else if (kind === "gypso") {
    for (let b = 0; b < 6; b++) {
      const t = 0.35 + b * 0.11;
      const [x, y] = quad(p0, c, p1, t);
      const side = b % 2 ? 1 : -1;
      const bl = len * (0.22 + rand() * 0.1);
      const ex = x + side * bl * 0.7;
      const ey = y - bl * 0.6;
      parts.push(<path key={`b${b}`} d={`M${r2(x)} ${r2(y)} Q${r2(x + side * bl * 0.2)} ${r2(y - bl * 0.5)} ${r2(ex)} ${r2(ey)}`} stroke={C.leaf} strokeWidth={0.6} fill="none" />);
      for (let k = 0; k < 6; k++) {
        parts.push(<circle key={`c${b}${k}`} cx={r2(ex + (rand() - 0.5) * 12)} cy={r2(ey + (rand() - 0.5) * 12)} r={r2(1.6 + rand() * 1.6)} fill={C.bloom3} stroke={C.bloom2} strokeWidth={0.4} />);
      }
    }
    for (let k = 0; k < 8; k++) {
      parts.push(<circle key={`t${k}`} cx={r2(p1[0] + (rand() - 0.5) * 14)} cy={r2(p1[1] + (rand() - 0.5) * 14)} r={r2(1.6 + rand() * 1.8)} fill={C.bloom3} stroke={C.bloom2} strokeWidth={0.4} />);
    }
  } else if (kind === "berries") {
    for (let k = 0; k < 7; k++) {
      const t = 0.6 + rand() * 0.4;
      const [x, y] = quad(p0, c, p1, t);
      parts.push(<path key={`s${k}`} d={`M${r2(x)} ${r2(y)} l${r2((rand() - 0.5) * 16)} ${r2(-6 - rand() * 8)}`} stroke={C.leaf} strokeWidth={0.6} />);
      parts.push(<circle key={`b${k}`} cx={r2(x + (rand() - 0.5) * 16)} cy={r2(y - 8 - rand() * 8)} r={r2(len * 0.025)} fill={C.accent} />);
    }
  }

  return (
    <g>
      <path d={stem} fill="none" stroke={kind === "wheat" ? C.foil : C.leaf} strokeWidth={Math.max(0.8, len * 0.008)} strokeLinecap="round" />
      {parts}
    </g>
  );
}

/* ------------------------------------------------------------- recipes */

type Item =
  | { k: "rose" | "peony" | "daisy" | "hibiscus" | "protea" | "bougain" | "frangipani"; r: number }
  | { k: "bud"; s: number }
  | { k: "leaf" | "monstera"; l: number; w: number }
  | { k: "branch"; kind: Parameters<typeof Branch>[0]["kind"]; len: number; bend: number };

type Recipe = { foliage: Item[]; blooms: Item[]; fillers: Item[] };

function recipe(style: FlowerStyle): Recipe {
  switch (style) {
    case "pivoines":
      return {
        foliage: [
          { k: "leaf", l: 120, w: 34 },
          { k: "branch", kind: "fern", len: 210, bend: 0.3 },
          { k: "leaf", l: 100, w: 30 },
          { k: "branch", kind: "eucalyptus", len: 190, bend: -0.25 },
        ],
        blooms: [{ k: "peony", r: 62 }, { k: "peony", r: 44 }, { k: "rose", r: 30 }],
        fillers: [{ k: "bud", s: 22 }, { k: "branch", kind: "gypso", len: 130, bend: 0.4 }],
      };
    case "champetre":
      return {
        foliage: [
          { k: "branch", kind: "wheat", len: 220, bend: 0.2 },
          { k: "branch", kind: "olive", len: 200, bend: -0.3 },
          { k: "branch", kind: "lavender", len: 190, bend: 0.25 },
        ],
        blooms: [{ k: "daisy", r: 34 }, { k: "daisy", r: 26 }, { k: "rose", r: 30 }],
        fillers: [{ k: "branch", kind: "lavender", len: 160, bend: -0.2 }, { k: "branch", kind: "gypso", len: 140, bend: 0.3 }],
      };
    case "eucalyptus":
      return {
        foliage: [
          { k: "branch", kind: "eucalyptus", len: 240, bend: 0.25 },
          { k: "branch", kind: "olive", len: 220, bend: -0.3 },
          { k: "branch", kind: "eucalyptus", len: 200, bend: -0.1 },
          { k: "branch", kind: "fern", len: 190, bend: 0.35 },
        ],
        blooms: [{ k: "rose", r: 26 }],
        fillers: [{ k: "branch", kind: "berries", len: 120, bend: 0.2 }, { k: "branch", kind: "gypso", len: 140, bend: -0.2 }],
      };
    case "tropical":
      return {
        foliage: [
          { k: "branch", kind: "palm", len: 260, bend: 0.25 },
          { k: "monstera", l: 150, w: 70 },
          { k: "branch", kind: "palm", len: 220, bend: -0.3 },
          { k: "leaf", l: 130, w: 40 },
        ],
        blooms: [{ k: "hibiscus", r: 56 }, { k: "hibiscus", r: 40 }],
        fillers: [{ k: "bud", s: 22 }, { k: "branch", kind: "berries", len: 120, bend: 0.3 }],
      };
    case "protea":
      return {
        foliage: [
          { k: "leaf", l: 120, w: 22 },
          { k: "branch", kind: "eucalyptus", len: 220, bend: 0.25 },
          { k: "leaf", l: 104, w: 20 },
          { k: "branch", kind: "fern", len: 190, bend: -0.3 },
        ],
        blooms: [{ k: "protea", r: 60 }, { k: "protea", r: 42 }, { k: "rose", r: 26 }],
        fillers: [{ k: "branch", kind: "berries", len: 120, bend: 0.3 }, { k: "branch", kind: "gypso", len: 130, bend: -0.25 }],
      };
    case "bougainvillier":
      return {
        foliage: [
          { k: "leaf", l: 84, w: 34 },
          { k: "branch", kind: "olive", len: 210, bend: 0.3 },
          { k: "leaf", l: 74, w: 30 },
          { k: "branch", kind: "olive", len: 180, bend: -0.25 },
        ],
        blooms: [{ k: "bougain", r: 46 }, { k: "bougain", r: 36 }, { k: "bougain", r: 30 }],
        fillers: [{ k: "bud", s: 16 }, { k: "branch", kind: "berries", len: 110, bend: 0.2 }],
      };
    case "frangipanier":
      return {
        foliage: [
          { k: "leaf", l: 150, w: 30 },
          { k: "branch", kind: "palm", len: 230, bend: 0.25 },
          { k: "leaf", l: 130, w: 26 },
          { k: "leaf", l: 120, w: 24 },
        ],
        blooms: [{ k: "frangipani", r: 40 }, { k: "frangipani", r: 34 }, { k: "frangipani", r: 28 }],
        fillers: [{ k: "bud", s: 20 }, { k: "branch", kind: "gypso", len: 120, bend: 0.3 }],
      };
    case "roses":
    default:
      return {
        foliage: [
          { k: "branch", kind: "eucalyptus", len: 230, bend: 0.25 },
          { k: "leaf", l: 110, w: 32 },
          { k: "branch", kind: "fern", len: 200, bend: -0.3 },
          { k: "leaf", l: 92, w: 28 },
        ],
        blooms: [{ k: "rose", r: 52 }, { k: "rose", r: 38 }, { k: "rose", r: 28 }],
        fillers: [{ k: "bud", s: 22 }, { k: "branch", kind: "gypso", len: 140, bend: 0.35 }, { k: "bud", s: 18 }],
      };
  }
}

function renderItem(it: Item, seed: number, ids: Defs): ReactNode {
  switch (it.k) {
    case "rose":
      return <Rose r={it.r} seed={seed} ids={ids} />;
    case "peony":
      return <Peony r={it.r} seed={seed} ids={ids} />;
    case "daisy":
      return <Daisy r={it.r} seed={seed} />;
    case "hibiscus":
      return <Hibiscus r={it.r} seed={seed} ids={ids} />;
    case "protea":
      return <Protea r={it.r} seed={seed} ids={ids} />;
    case "bougain":
      return <Bougainvillea r={it.r} seed={seed} ids={ids} />;
    case "frangipani":
      return <Frangipani r={it.r} seed={seed} ids={ids} />;
    case "bud":
      return <Bud s={it.s} ids={ids} />;
    case "leaf":
      return <Leaf l={it.l} w={it.w} ids={ids} />;
    case "monstera":
      return <Leaf l={it.l} w={it.w} ids={ids} cuts />;
    case "branch":
      return <Branch len={it.len} bend={it.bend} kind={it.kind} seed={seed} ids={ids} />;
  }
}

function useDefs(): Defs {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  return { petal: `p${id}`, petalDeep: `pd${id}`, leaf: `l${id}`, foil: `f${id}` };
}

/* ----------------------------------------------------------- compositions */

/**
 * A bouquet anchored on the top-left corner of its box.
 * Mirror it with CSS (scale-x-[-1] / scale-y-[-1]) for the other corners.
 */
export function FlowerCorner({
  style,
  density = 0.6,
  seed = 7,
  className,
}: {
  style: FlowerStyle;
  density?: number;
  seed?: number;
  className?: string;
}) {
  const ids = useDefs();
  if (style === "aucune") return null;
  const rec = recipe(style);
  const rand = rng(seed * 97 + 13);
  const scale = 0.7 + density * 0.45;
  const nodes: ReactNode[] = [];

  // foliage fans out of the corner
  const fol = [...rec.foliage, ...(density > 0.5 ? rec.foliage.slice(0, 2) : [])];
  fol.forEach((it, i) => {
    const a = 100 + (i / Math.max(1, fol.length - 1)) * 72 + (rand() - 0.5) * 8;
    nodes.push(
      <g key={`f${i}`} className="bt-sway" style={{ animationDelay: `${-i * 1.3}s` }} transform={`translate(${r2(18 + rand() * 20)} ${r2(18 + rand() * 20)}) rotate(${r2(a)}) scale(${r2(scale * (0.85 + rand() * 0.25))})`}>
        {renderItem(it, seed + i * 11, ids)}
      </g>,
    );
  });

  // fillers near the tips
  const fil = [...rec.fillers, ...(density > 0.4 ? rec.fillers : [])];
  fil.forEach((it, i) => {
    const a = 108 + rand() * 58;
    const d = 70 + rand() * 50;
    const rad = ((a - 90) * Math.PI) / 180;
    nodes.push(
      <g key={`x${i}`} className="bt-sway" style={{ animationDelay: `${-i * 0.9}s` }} transform={`translate(${r2(40 + Math.cos(rad) * d)} ${r2(40 + Math.sin(rad) * d)}) rotate(${r2(a)}) scale(${r2(scale)})`}>
        {renderItem(it, seed + 300 + i * 7, ids)}
      </g>,
    );
  });

  // blooms clustered on the corner
  const spots: [number, number][] = [
    [70, 66],
    [138, 44],
    [44, 140],
    [120, 120],
    [190, 30],
    [30, 196],
  ];
  const nb = Math.min(spots.length, Math.round(rec.blooms.length + density * 2));
  for (let i = 0; i < nb; i++) {
    const it = rec.blooms[i % rec.blooms.length];
    const [x, y] = spots[i];
    const s = scale * (i < rec.blooms.length ? 1 : 0.72);
    nodes.push(
      <g key={`b${i}`} transform={`translate(${r2(x)} ${r2(y)}) rotate(${r2(rand() * 360)}) scale(${r2(s)})`}>
        {renderItem(it, seed + 900 + i * 31, ids)}
      </g>,
    );
  }

  return (
    <svg viewBox="0 0 290 290" className={className} aria-hidden="true" overflow="visible">
      <GradientDefs ids={ids} />
      <g className="bt-grow">{nodes}</g>
    </svg>
  );
}

/** A garland that follows an arch: a floral crown with foliage sweeping down both sides. */
export function FlowerGarland({ style, density = 0.6, seed = 3, className }: { style: FlowerStyle; density?: number; seed?: number; className?: string }) {
  const ids = useDefs();
  if (style === "aucune") return null;
  const rec = recipe(style);
  const rand = rng(seed * 31 + 5);
  const cx = 300;
  const cy = 300;
  const R = 270;
  const at = (deg: number): [number, number] => {
    const f = (deg * Math.PI) / 180;
    return [cx + R * Math.cos(f), cy - R * Math.sin(f)];
  };
  const back: ReactNode[] = [];
  const front: ReactNode[] = [];
  const reach = 34 + density * 30; // degrees covered on each side

  // foliage sweeping away from the crown, tangent to the arch
  const nF = 4 + Math.round(density * 3);
  for (const side of [1, -1]) {
    for (let i = 0; i < nF; i++) {
      const phi = 90 - side * (2 + (i / nF) * reach);
      const [x, y] = at(phi);
      const alpha = side === 1 ? 180 - phi : -phi;
      const it = rec.foliage[(i + (side === 1 ? 0 : 1)) % rec.foliage.length];
      const s = 0.62 - (i / nF) * 0.3 + rand() * 0.06;
      back.push(
        <g key={`f${side}${i}`} className="bt-sway" style={{ animationDelay: `${-i * 0.8}s` }} transform={`translate(${r2(x)} ${r2(y)}) rotate(${r2(alpha + side * (rand() * 14 - 4))}) scale(${r2(s)})`}>
          {renderItem(it, seed + i * 13 + (side === 1 ? 0 : 99), ids)}
        </g>,
      );
    }
    // fillers poking outwards
    for (let i = 0; i < 2 + Math.round(density * 2); i++) {
      const phi = 90 - side * (6 + rand() * reach * 0.7);
      const [x, y] = at(phi);
      const it = rec.fillers[i % rec.fillers.length];
      front.push(
        <g key={`x${side}${i}`} transform={`translate(${r2(x)} ${r2(y)}) rotate(${r2(side * (40 + rand() * 60))}) scale(${r2(0.45 + rand() * 0.15)})`}>
          {renderItem(it, seed + 700 + i * 5 + side, ids)}
        </g>,
      );
    }
  }

  // the crown: a main bloom with companions
  const blooms: { phi: number; s: number }[] = [
    { phi: 90, s: 0.78 },
    { phi: 79, s: 0.55 },
    { phi: 101, s: 0.5 },
  ];
  if (density > 0.45) blooms.push({ phi: 70, s: 0.38 }, { phi: 110, s: 0.36 });
  if (density > 0.75) blooms.push({ phi: 90 - reach * 0.8, s: 0.34 }, { phi: 90 + reach * 0.85, s: 0.3 });
  blooms.forEach((b, i) => {
    const [x, y] = at(b.phi);
    const it = rec.blooms[i % rec.blooms.length];
    front.push(
      <g key={`b${i}`} transform={`translate(${r2(x)} ${r2(y + (i === 0 ? -4 : 0))}) rotate(${r2(rand() * 360)}) scale(${r2(b.s)})`}>
        {renderItem(it, seed + 500 + i * 17, ids)}
      </g>,
    );
  });

  return (
    <svg viewBox="0 -40 600 300" className={className} aria-hidden="true" overflow="visible">
      <GradientDefs ids={ids} />
      <g className="bt-grow" style={{ transformOrigin: "50% 0" }}>
        {back}
        {front}
      </g>
    </svg>
  );
}

/** A small horizontal ornament used between sections. */
export function FlowerSprig({ style, seed = 11, className }: { style: FlowerStyle; seed?: number; className?: string }) {
  const ids = useDefs();
  const rec = recipe(style === "aucune" ? "eucalyptus" : style);
  const fol = rec.foliage[0];
  const bloom = rec.blooms[0];
  return (
    <svg viewBox="-160 -50 320 100" className={className} aria-hidden="true" overflow="visible">
      <GradientDefs ids={ids} />
      {style === "aucune" ? (
        <g stroke={C.foil} fill="none" strokeWidth={1}>
          <path d="M-140 0 H-24 M24 0 H140" />
          <path d="M0 -12 L12 0 L0 12 L-12 0Z" fill={C.foil} fillOpacity={0.2} />
          <circle r={3} fill={C.foil} />
        </g>
      ) : (
        <>
          <g transform="translate(-8 4) rotate(-82) scale(0.55)">{renderItem(fol, seed, ids)}</g>
          <g transform="translate(8 4) rotate(82) scale(0.55)">{renderItem(fol, seed + 1, ids)}</g>
          <g transform="scale(0.42)">{renderItem(bloom, seed + 2, ids)}</g>
        </>
      )}
    </svg>
  );
}

/** One petal, used by the floating petals layer. */
export function PetalShape({ className }: { className?: string }) {
  return (
    <svg viewBox="-10 -14 20 22" className={className} aria-hidden="true">
      <path d="M0 6 C8 2 8 -9 0 -13 C-8 -9 -8 2 0 6Z" fill={C.bloom} stroke={C.bloom2} strokeWidth={0.8} />
      <path d="M0 4 Q1 -4 0 -11" stroke={C.bloom2} strokeWidth={0.6} fill="none" />
    </svg>
  );
}

import type { ThemeId } from "@/lib/book/types";

/** Petites scènes carrées, une par aventure (couvertures d'aperçu et cartes du formulaire). */

function Stars({ color = "#fff", seed = 1 }: { color?: string; seed?: number }) {
  const pts = Array.from({ length: 7 }, (_, i) => [(i * 53 + seed * 29) % 190 + 5, (i * 37 + seed * 17) % 70 + 8, (i % 3) + 1.4]);
  return (
    <g fill={color}>
      {pts.map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} opacity={0.85} />
      ))}
    </g>
  );
}

function Foret() {
  return (
    <>
      <rect width="200" height="200" fill="#bfe8c6" />
      <circle cx="152" cy="46" r="22" fill="#ffd45e" />
      <path d="M0 150 Q50 118 100 140 T200 128 V200 H0Z" fill="#5fb46d" />
      {[
        [38, 92, 34, "#2f8f4e"],
        [96, 78, 42, "#3aa05a"],
        [160, 98, 30, "#2a7f45"],
      ].map(([x, y, r, c], i) => (
        <g key={i}>
          <rect x={(x as number) - 5} y={(y as number) + 10} width="10" height="60" rx="4" fill="#7a4a2a" />
          <circle cx={x as number} cy={y as number} r={r as number} fill={c as string} />
          <circle cx={(x as number) - (r as number) / 3} cy={(y as number) - (r as number) / 3} r={(r as number) / 3} fill="#fff" opacity="0.12" />
        </g>
      ))}
      <path d="M0 176 Q60 158 120 172 T200 166 V200 H0Z" fill="#2f8f4e" />
      <g fill="#fff3a1">
        <circle cx="70" cy="132" r="2.2" />
        <circle cx="130" cy="124" r="2" />
        <circle cx="112" cy="150" r="1.8" />
        <circle cx="54" cy="160" r="1.6" />
      </g>
    </>
  );
}

function Etoiles() {
  return (
    <>
      <rect width="200" height="200" fill="#232a63" />
      <Stars seed={3} />
      <Stars seed={7} color="#ffe48a" />
      <circle cx="150" cy="48" r="22" fill="#ffe48a" />
      <circle cx="160" cy="42" r="20" fill="#232a63" />
      <circle cx="58" cy="126" r="30" fill="#ff7aa8" />
      <ellipse cx="58" cy="126" rx="50" ry="10" fill="none" stroke="#ffd1df" strokeWidth="5" transform="rotate(-18 58 126)" />
      <g transform="translate(128 104) rotate(32)">
        <path d="M0 -34 C14 -20 14 10 10 26 H-10 C-14 10 -14 -20 0 -34Z" fill="#fff" />
        <circle cx="0" cy="-6" r="6" fill="#4fc3f7" />
        <path d="M-10 14 L-20 30 L-10 26Z M10 14 L20 30 L10 26Z" fill="#d81b60" />
        <path d="M-6 26 Q0 46 6 26Z" fill="#ffb02e" />
      </g>
      <path d="M0 186 Q100 170 200 186 V200 H0Z" fill="#8c6fd6" />
    </>
  );
}

function Ocean() {
  return (
    <>
      <rect width="200" height="200" fill="#bdeefb" />
      <rect y="52" width="200" height="148" fill="#2a9bd0" />
      <path d="M0 52 Q25 42 50 52 T100 52 T150 52 T200 52 V62 H0Z" fill="#6ccdf0" />
      <path d="M0 200 V168 Q40 150 70 170 T140 160 T200 172 V200Z" fill="#1d6f99" />
      <path d="M30 168 q6 -30 -4 -46 M38 166 q10 -22 4 -36" stroke="#ff7aa8" strokeWidth="6" strokeLinecap="round" fill="none" />
      <path d="M160 170 q-4 -26 8 -40" stroke="#ffb02e" strokeWidth="6" strokeLinecap="round" fill="none" />
      {[
        [84, 100, "#ffb02e", 1],
        [132, 128, "#ff7aa8", -1],
        [112, 82, "#ffe48a", 1],
      ].map(([x, y, c, d], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${d} 1)`}>
          <ellipse rx="16" ry="10" fill={c as string} />
          <path d="M-14 0 L-28 -10 L-28 10Z" fill={c as string} />
          <circle cx="8" cy="-2" r="2.4" fill="#232a63" />
        </g>
      ))}
      <g fill="#fff" opacity="0.7">
        <circle cx="96" cy="70" r="3" />
        <circle cx="102" cy="62" r="2" />
        <circle cx="150" cy="96" r="2.6" />
      </g>
    </>
  );
}

function Savane() {
  return (
    <>
      <rect width="200" height="200" fill="#ffd79a" />
      <circle cx="100" cy="92" r="44" fill="#ff9f43" />
      <circle cx="100" cy="92" r="30" fill="#ffc15e" />
      <path d="M0 140 Q60 124 120 136 T200 130 V200 H0Z" fill="#e0a04a" />
      <g fill="#6b3f22">
        <path d="M146 140 C150 112 146 96 140 84 H160 C154 96 152 112 156 140Z" />
        <ellipse cx="150" cy="80" rx="30" ry="9" />
        <ellipse cx="138" cy="70" rx="14" ry="6" />
        <ellipse cx="164" cy="72" rx="12" ry="5" />
      </g>
      <g fill="#c77b2a">
        <rect x="44" y="104" width="5" height="40" />
        <rect x="56" y="104" width="5" height="40" />
        <ellipse cx="52" cy="104" rx="14" ry="8" />
        <path d="M58 100 L72 62 L78 64 L66 102Z" />
        <ellipse cx="76" cy="60" rx="8" ry="5" />
      </g>
      <path d="M0 176 Q50 162 100 174 T200 168 V200 H0Z" fill="#b5772f" />
    </>
  );
}

function Dinosaures() {
  return (
    <>
      <rect width="200" height="200" fill="#d6f0c2" />
      <path d="M120 120 L150 56 L164 56 L194 120Z" fill="#8a6a5a" />
      <path d="M150 56 Q157 44 164 56Z" fill="#ff7a45" />
      <circle cx="150" cy="40" r="7" fill="#fff" opacity="0.8" />
      <circle cx="162" cy="30" r="9" fill="#fff" opacity="0.7" />
      <path d="M0 140 Q60 118 120 136 T200 126 V200 H0Z" fill="#7cbf4e" />
      <g fill="#3aa0a0">
        <ellipse cx="74" cy="138" rx="34" ry="20" />
        <path d="M96 132 Q120 110 116 76 L128 74 Q134 116 104 142Z" />
        <ellipse cx="124" cy="72" rx="12" ry="8" />
        <path d="M42 138 Q20 140 10 150 Q30 148 46 146Z" />
        <rect x="56" y="148" width="10" height="22" rx="4" />
        <rect x="82" y="148" width="10" height="22" rx="4" />
      </g>
      <circle cx="128" cy="70" r="1.8" fill="#232a63" />
      <g fill="#fff" opacity="0.35">
        <circle cx="66" cy="132" r="4" />
        <circle cx="80" cy="128" r="3" />
      </g>
      <path d="M0 180 Q60 166 120 178 T200 172 V200 H0Z" fill="#4f9a3a" />
    </>
  );
}

function Fleuve() {
  return (
    <>
      <rect width="200" height="200" fill="#ffcfa8" />
      <circle cx="58" cy="64" r="24" fill="#ff8a5c" />
      <path d="M0 112 Q60 96 120 108 T200 100 V200 H0Z" fill="#3d8f7a" />
      <path d="M0 132 Q70 118 130 132 T200 126 V172 Q120 158 60 172 T0 168Z" fill="#3fa9d6" />
      <path d="M20 150 q20 -6 40 0 M110 146 q20 -6 40 0" stroke="#bfe9fb" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d="M70 144 H140 Q134 158 104 158 Q78 158 70 144Z" fill="#8a4b25" />
      <rect x="102" y="120" width="3" height="26" fill="#6b3f22" />
      <path d="M105 122 L124 138 H105Z" fill="#fff6e8" />
      <g fill="#2a7f45">
        <rect x="160" y="70" width="5" height="44" rx="2" fill="#7a4a2a" />
        <path d="M162 70 q-26 -6 -32 8 q16 -6 32 -8Z M162 70 q26 -6 32 8 q-16 -6 -32 -8Z M162 70 q-10 -20 -26 -18 q14 4 26 18Z M162 70 q12 -20 26 -16 q-14 2 -26 16Z" />
      </g>
      <path d="M0 184 Q70 172 130 184 T200 180 V200 H0Z" fill="#2f6f5e" />
    </>
  );
}

function Imagine() {
  return (
    <>
      <rect width="200" height="200" fill="#efe6fb" />
      <circle cx="150" cy="54" r="22" fill="#fff6c9" />
      <g fill="#fff">
        <circle cx="40" cy="40" r="2.5" />
        <circle cx="90" cy="26" r="2" />
        <circle cx="110" cy="70" r="2.5" />
        <circle cx="30" cy="96" r="2" />
      </g>
      <path d="M0 130 Q50 104 100 124 T200 118 V200 H0Z" fill="#b8a2e3" />
      <path d="M0 160 Q60 138 120 156 T200 150 V200 H0Z" fill="#8e74cf" />
      <path d="M86 150 V110 l14 -16 l14 16 V150Z" fill="#fff" opacity="0.9" />
      <path d="M96 150 v-16 a4 4 0 0 1 8 0 v16Z" fill="#8e74cf" />
    </>
  );
}

function Surprise() {
  return (
    <>
      <rect width="200" height="200" fill="#fdeaf1" />
      <rect x="62" y="92" width="76" height="62" rx="6" fill="#c01d62" />
      <rect x="56" y="78" width="88" height="20" rx="5" fill="#e0457f" />
      <rect x="95" y="78" width="10" height="76" fill="#ffd166" />
      <path d="M100 78 q-26 -26 -32 -6 q4 8 32 6Z M100 78 q26 -26 32 -6 q-4 8 -32 6Z" fill="#ffd166" />
      <g fill="#ffb3cc">
        <circle cx="40" cy="56" r="3" />
        <circle cx="160" cy="44" r="3" />
        <circle cx="168" cy="120" r="2.5" />
        <circle cx="30" cy="132" r="2.5" />
      </g>
    </>
  );
}

const SCENES: Record<ThemeId, () => React.ReactElement> = {
  custom: Imagine,
  surprise: Surprise,
  foret: Foret,
  etoiles: Etoiles,
  ocean: Ocean,
  savane: Savane,
  dinosaures: Dinosaures,
  fleuve: Fleuve,
};

export default function SceneArt({ theme, className }: { theme: ThemeId; className?: string }) {
  const Scene = SCENES[theme];
  return (
    <svg viewBox="0 0 200 200" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <Scene />
    </svg>
  );
}

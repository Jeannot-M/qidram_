/**
 * Les quatre dessins de « Comment ça marche », faits pour Melostudio (SVG, aucune image à charger).
 * Même trait, mêmes trois roses : contour --rose-mid, fond --rose-soft, accent --rose.
 */
const line = {
  stroke: "var(--rose-mid)",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;
const SOFT = "var(--rose-soft)";
const ROSE = "var(--rose)";
const WHITE = "#ffffff";

/** Cœur centré sur 0,0, environ 12 de large. */
const HEART = "M0 5.2C-3.6 2.6-6 .5-6-2.1-6-4-4.6-5.3-3-5.3c1.3 0 2.4.7 3 1.9.6-1.2 1.7-1.9 3-1.9 1.6 0 3 1.3 3 3.2C6 .5 3.6 2.6 0 5.2Z";

/** Un tirage photo avec un portrait, centré sur 0,0. */
function Portrait() {
  return (
    <>
      <rect x="-12" y="-15" width="24" height="30" rx="2.5" fill={WHITE} {...line} />
      <rect x="-8" y="-11" width="16" height="17" rx="1" fill={SOFT} />
      <circle cy="-4.8" r="3.2" fill={ROSE} />
      <path d="M-6 6c0-3.8 2.6-6 6-6s6 2.2 6 6Z" fill={ROSE} />
    </>
  );
}

const ART = {
  photos: (
    <>
      <g transform="translate(21 30) rotate(-10)">
        <Portrait />
      </g>
      <g transform="translate(43 34) rotate(9)">
        <Portrait />
      </g>
      <path d={HEART} transform="translate(32 53) scale(1.15)" fill={ROSE} stroke={WHITE} strokeWidth="2" />
    </>
  ),
  story: (
    <>
      <rect x="9" y="9" width="38" height="46" rx="4" fill={WHITE} {...line} />
      <path d="M13 9h5v46h-5a4 4 0 0 1-4-4V13a4 4 0 0 1 4-4Z" fill={SOFT} {...line} />
      <path d={HEART} transform="translate(32.5 20)" fill={ROSE} />
      <path d="M25 32h15M25 39h10M25 46h6" fill="none" {...line} />
      <g transform="translate(37 49) rotate(45)">
        <path d="M-3.5-29h7v22L0 0l-3.5-7Z" fill={WHITE} {...line} />
        <path d="M-3.5-29h7v5h-7Z" fill={ROSE} {...line} />
      </g>
    </>
  ),
  length: (
    <>
      <path d="M26 6h10M31 6v6" fill="none" {...line} />
      <circle cx="31" cy="34" r="22" fill={WHITE} {...line} />
      <path d="M31 34V17a17 17 0 0 1 14.7 25.5Z" fill={SOFT} />
      <path d="M31 17v17l14.7 8.5" fill="none" {...line} />
      <path d="M14 34h2M31 51v-2" fill="none" {...line} />
      <circle cx="49" cy="50" r="9" fill={ROSE} stroke={WHITE} strokeWidth="2" />
      <path d="M49 46v8M45 50h8" fill="none" stroke={WHITE} strokeWidth="2.2" strokeLinecap="round" />
    </>
  ),
  gift: (
    <>
      <path d="M32 18c-4-9-14-11-15-5-.8 4.5 7 6 15 5Zm0 0c4-9 14-11 15-5 .8 4.5-7 6-15 5Z" fill={SOFT} {...line} />
      <rect x="11" y="28" width="42" height="28" rx="3" fill={WHITE} {...line} />
      <rect x="7" y="18" width="50" height="10" rx="3" fill={ROSE} {...line} />
      <circle cx="32" cy="42" r="9" fill={SOFT} />
      <path d="M29.5 37.6v8.8l7-4.4Z" fill="var(--rose-mid)" stroke="var(--rose-mid)" strokeWidth="1.5" strokeLinejoin="round" />
    </>
  ),
};

export type HowIconName = keyof typeof ART;

export default function HowIcon({ name }: { name: HowIconName }) {
  return (
    <svg className="how__icon" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      {ART[name]}
    </svg>
  );
}

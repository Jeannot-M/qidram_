import type { ThemeId } from "@/lib/book/types";
import { coverTitle } from "./BookCover";

const ART: Partial<Record<ThemeId, string>> = {
  foret: "foret",
  etoiles: "etoiles",
  ocean: "ocean",
  savane: "savane",
  dinosaures: "dinosaures",
  fleuve: "fleuve",
};

/** Le livre en volume, illustration en pleine couverture : l'aperçu du dernier écran. */
export default function BookVolume({ name, theme }: { name: string; theme: ThemeId }) {
  const title = coverTitle(name, theme);
  return (
    <div className="vol" role="img" aria-label={`Couverture du livre : ${title}`}>
      <div className="vol__book">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/livre/couv-${ART[theme] ?? "magie"}.webp`} alt="" className="vol__art" />
        <span className="vol__shade" aria-hidden="true" />
        <span className="vol__kicker" aria-hidden="true">Qidram · Il était une fois</span>
        <span className="vol__title" aria-hidden="true">{title}</span>
      </div>
    </div>
  );
}

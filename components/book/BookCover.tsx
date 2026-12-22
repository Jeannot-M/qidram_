import { themeOf } from "@/lib/book/config";
import type { ThemeId } from "@/lib/book/types";
import SceneArt from "./SceneArt";

/** Titre d'aperçu : « Grace et la forêt qui chante ». */
export function coverTitle(name: string, theme: ThemeId) {
  const who = name.trim() || "Votre enfant";
  if (theme === "custom" || theme === "surprise") return `La grande aventure ${/^[aeiouyéèêàâîïôûh]/i.test(who) ? "d’" : "de "}${who}`;
  const t = themeOf(theme).title;
  return `${who} et ${t.charAt(0).toLowerCase()}${t.slice(1)}`;
}

/** Couverture carrée d'aperçu, mise à jour en direct pendant que le parent répond. */
export default function BookCover({ name, theme, size = "lg" }: { name: string; theme: ThemeId; size?: "sm" | "lg" }) {
  return (
    <div className={`cover cover--${size}`} role="img" aria-label={`Couverture : ${coverTitle(name, theme)}`}>
      <SceneArt theme={theme} className="cover__art" />
      <span className="cover__spine" aria-hidden="true" />
      <span className="cover__title" aria-hidden="true">
        {coverTitle(name, theme)}
      </span>
      {size === "lg" && (
        <span className="cover__by" aria-hidden="true">
          Une histoire écrite pour {name.trim() || "votre enfant"}
        </span>
      )}
    </div>
  );
}

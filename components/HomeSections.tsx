import { EXAMPLES } from "@/lib/config";

/** Vos vraies vidéos. Rien ne s'affiche tant que EXAMPLES est vide. */
export function Showcase() {
  if (EXAMPLES.length === 0) return null;
  return (
    <section className="show" aria-label="Vidéos de nos clients">
      <div className="show__videos" data-count={EXAMPLES.length}>
        {EXAMPLES.map((v) => (
          <figure key={v.video}>
            <video src={v.video} poster={v.poster} controls playsInline preload="none" aria-label={`Vidéo : ${v.title}`} />
            <figcaption>
              <b>{v.title}</b>
              {v.quote && <span>«&nbsp;{v.quote}&nbsp;»</span>}
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

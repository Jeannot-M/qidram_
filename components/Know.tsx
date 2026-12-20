import { FlowerCorner } from "./botanics";

/** Seulement ce que « Comment ça marche » ne dit pas déjà. */
const KNOW = [
  { lead: "Vous êtes remboursé", text: "si nous ne pouvons pas créer votre vidéo." },
  { lead: "Vos photos restent privées.", text: "Rien n’est publié sans votre accord." },
  { lead: "Prenez des photos nettes.", text: "La vidéo est faite avec l’aide de l’IA : les visages peuvent changer un peu." },
  { lead: "Entre adultes d’accord.", text: "Chaque personne sur les photos doit accepter. Pas d’enfants." },
];

/** « Ce qu'il faut savoir » : une carte d'invitation, avec des bouquets aux coins. */
export default function Know() {
  return (
    <section className="know" aria-labelledby="know-title">
      <div className="wrap">
        <div className="know__card">
          <FlowerCorner style="roses" density={0.7} seed={21} className="know__fl know__fl--a" />
          <FlowerCorner style="pivoines" density={0.6} seed={6} className="know__fl know__fl--b" />
          <h2 id="know-title">Ce qu’il faut savoir</h2>
          <ul>
            {KNOW.map((k) => (
              <li key={k.lead}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <p>
                  <b>{k.lead}</b> {k.text}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

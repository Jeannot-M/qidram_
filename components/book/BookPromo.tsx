import Link from "next/link";
import BookCover from "./BookCover";

/** Sur l'accueil : l'autre cadeau Qidram, le livre pour enfant. */
export default function BookPromo() {
  return (
    <section className="promo" aria-labelledby="promo-title">
      <div className="wrap promo__grid">
        <div className="promo__book">
          <BookCover name="Grace" theme="savane" />
        </div>
        <div>
          <h2 id="promo-title">Et pour les enfants, un livre où ils sont les héros</h2>
          <p>Une histoire illustrée écrite pour votre enfant, avec son prénom et son visage sur chaque page.</p>
          <Link href="/livre" className="promo__link">
            Découvrir le livre
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M5 12h14m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Link>
        </div>
      </div>
    </section>
  );
}

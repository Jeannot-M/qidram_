import type { Metadata } from "next";
import Link from "next/link";
import { getSales } from "@/lib/book/keys";
import { BRAND } from "@/lib/config";
import { BrandMark } from "@/components/book/Topbar";

export const metadata: Metadata = {
  title: "Un livre dont votre enfant est le héros · Qidram",
  description: "Un album illustré écrit pour votre enfant, avec son prénom et son visage sur chaque page.",
};

export const dynamic = "force-dynamic";

export default async function LivrePage() {
  const { price: BOOK_PRICE } = await getSales();
  return (
    <div className="cz">
      <header className="cz__bar">
        <Link href="/" className="cz__brand">
          <BrandMark />
          {BRAND}
        </Link>
        <Link href="/suivi" className="cz__back">
          Ma commande
        </Link>
      </header>

      <main className="cz__hero">
        <h1 className="cz__display">
          Il était une fois… <em>votre enfant.</em>
        </h1>
        <p className="cz__lead">Un album illustré dont il ou elle est le héros, avec son prénom et son visage sur chaque page.</p>
        <Link href="/livre/commander" className="cz__go">
          Commencer son histoire
          <span aria-hidden="true">→</span>
        </Link>
        <p className="cz__fine">2 minutes · {BOOK_PRICE}&nbsp;$ · livre PDF de 24 pages</p>
      </main>

      <footer className="cz__foot">
        <span>
          {BRAND} · Des histoires écrites pour eux.
        </span>
        <Link href="/">Nos vidéos</Link>
      </footer>
    </div>
  );
}

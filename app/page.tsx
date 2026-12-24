import type { Metadata } from "next";
import type React from "react";
import { cookies } from "next/headers";
import Link from "next/link";
import "./home.css";
import "./gateway.css";
import { FlowerCorner } from "@/components/botanics";
import { BrandMark } from "@/components/book/Topbar";
import ArchImage from "@/components/ArchImage";
import ResumeBanner from "@/components/ResumeBanner";
import WhatsAppIcon from "@/components/WhatsAppIcon";
import { BRAND, WHATSAPP } from "@/lib/config";
import { cleanInterest, INTEREST_COOKIE, type Interest } from "@/lib/visit";

export const metadata: Metadata = {
  title: "Qidram : votre histoire, en film ou en livre",
  description: "Le film de votre histoire d’amour, ou un livre illustré dont votre enfant est le héros. Fait à partir de vos photos et de vos mots.",
};

const WA_LINK = WHATSAPP && `https://wa.me/${WHATSAPP}?text=${encodeURIComponent("Bonjour Qidram, j’ai une question.")}`;

function Arrow() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5 12h14m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

type Door = { key: Interest; href: string; img: { src: string; srcSet?: string; w: number; h: number; pos: string }; title: string; line: string; go: string };

const DOORS: Record<Interest, Door> = {
  movie: {
    key: "movie",
    href: "/film",
    img: { src: "/couple-720.webp", srcSet: "/couple-720.webp 720w, /couple-1200.webp 1200w", w: 720, h: 792, pos: "45% 18%" },
    title: "Le film de votre amour",
    line: "Deux photos, votre rencontre, un court film animé.",
    go: "Voir le film",
  },
  book: {
    key: "book",
    href: "/livre",
    img: { src: "/livre/couv-savane.webp", w: 900, h: 900, pos: "46% 62%" },
    title: "Le livre de votre enfant",
    line: "Son prénom et son visage, sur chaque page.",
    go: "Voir le livre",
  },
};

/** L'accueil : deux arches, le film et le livre. Celle que le visiteur a déjà regardée passe en premier. */
export default async function Home() {
  const jar = await cookies();
  const first: Interest = cleanInterest(jar.get(INTEREST_COOKIE)?.value) ?? "movie";
  const order = first === "book" ? [DOORS.book, DOORS.movie] : [DOORS.movie, DOORS.book];

  return (
    <main className="home gate">
      <div className="wrap gate__wrap">
        <div className="topbar">
          <Link href="/" className="brand">
            <BrandMark />
            <span>{BRAND}</span>
          </Link>
          <Link href="/suivi" className="topbar__link">
            Ma commande
          </Link>
        </div>

        <header className="gate__head">
          <h1>
            Votre histoire, en&nbsp;<em>film</em> ou en&nbsp;<em>livre</em>
          </h1>
          <p>Deux cadeaux faits pour vous seuls, avec vos photos et vos mots.</p>
        </header>

        <ResumeBanner />

        <div className="gate__doors">
          <FlowerCorner style="pivoines" density={0.55} seed={2} className="gate__fl gate__fl--a" />
          <FlowerCorner style="roses" density={0.5} seed={33} className="gate__fl gate__fl--b" />
          {order.map((d, n) => (
            <Link key={d.key} href={d.href} className={`door door--${d.key}`} style={{ "--i": n } as React.CSSProperties}>
              <span className="door__arch">
                <ArchImage
                  src={d.img.src}
                  srcSet={d.img.srcSet}
                  sizes="(min-width: 56rem) 22rem, 45vw"
                  width={d.img.w}
                  height={d.img.h}
                  style={{ objectPosition: d.img.pos }}
                  fetchPriority={n === 0 ? "high" : undefined}
                  alt=""
                />
              </span>
              <span className="door__title">{d.title}</span>
              <span className="door__line">{d.line}</span>
              <span className="door__go">
                {d.go}
                <Arrow />
              </span>
            </Link>
          ))}
        </div>

        <p className="gate__trust">
          <span>Paiement par mobile money</span>
          <span>Remboursé si nous ne pouvons pas le faire</span>
          <span>Vos photos restent privées</span>
        </p>
      </div>

      <footer className="foot">
        {WA_LINK && (
          <a href={WA_LINK} target="_blank" rel="noopener noreferrer" className="wa-link">
            <WhatsAppIcon />
            Une question&nbsp;? Écrivez-nous
          </a>
        )}
        <p>{BRAND}</p>
      </footer>
    </main>
  );
}

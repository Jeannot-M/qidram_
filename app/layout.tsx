import type { Metadata, Viewport } from "next";
import { Figtree, Fraunces } from "next/font/google";
import "./globals.css";
import { Suspense } from "react";
import WhatsAppFab from "@/components/WhatsAppFab";
import TopLoader from "@/components/TopLoader";
import InterestMemory from "@/components/InterestMemory";

const body = Figtree({
  subsets: ["latin", "latin-ext"],
  variable: "--font-body",
  display: "swap",
});

// Titres, prix et récits : Fraunces sur tout le site (palette A : Fraunces + Figtree).
const display = Fraunces({
  subsets: ["latin", "latin-ext"],
  style: ["normal", "italic"],
  axes: ["opsz"],
  variable: "--font-display",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Qidram : votre histoire d’amour, en vidéo",
  description: "Deux photos, votre histoire avec vos mots, et nous en faisons une vidéo animée à offrir et à garder.",
  applicationName: "Qidram",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Le clavier Android pousse la fenêtre de commande au lieu de la recouvrir.
  interactiveWidget: "resizes-content",
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${body.variable} ${display.variable}`}>
      <body>
        <Suspense fallback={null}>
          <TopLoader />
        </Suspense>
        <Suspense fallback={null}>
          <InterestMemory />
        </Suspense>
        {children}
        <WhatsAppFab />
      </body>
    </html>
  );
}

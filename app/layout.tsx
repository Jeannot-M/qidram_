import type { Metadata, Viewport } from "next";
import { Figtree, Sansita } from "next/font/google";
import "./globals.css";

const body = Figtree({
  subsets: ["latin", "latin-ext"],
  variable: "--font-body",
  display: "swap",
});

const display = Sansita({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "700", "800"],
  variable: "--font-display",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Melostudio : votre histoire d’amour, en vidéo",
  description: "Deux photos, votre histoire avec vos mots, et nous en faisons une vidéo animée à offrir et à garder.",
  applicationName: "Melostudio",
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
      <body>{children}</body>
    </html>
  );
}

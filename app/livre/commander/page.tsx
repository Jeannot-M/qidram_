import type { Metadata } from "next";
import BookComposer from "@/components/book/BookComposer";
import { isAdmin } from "@/lib/admin-auth";
import { getSales } from "@/lib/book/keys";

export const metadata: Metadata = {
  title: "Créer son livre · Qidram",
  robots: { index: false, follow: true },
};

export const dynamic = "force-dynamic";

export default async function CommanderLivre() {
  const { price, testMode, parentPrice } = await getSales();
  // Le mode test ne s'affiche (et ne marche) que pour l'admin connecté.
  return <BookComposer price={price} parentPrice={parentPrice} test={testMode && (await isAdmin())} />;
}

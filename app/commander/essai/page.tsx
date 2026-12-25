import type { Metadata } from "next";
import WeddingComposer from "@/components/wedding/WeddingComposer";
import { isAdmin } from "@/lib/admin-auth";
import { getSales } from "@/lib/book/keys";
import { BRAND } from "@/lib/config";

export const metadata: Metadata = {
  title: `Commander ma vidéo · ${BRAND}`,
};

/** La commande vue par l'admin connecté : proxy.ts la sert à l'adresse « /commander ». */
export default async function CommanderAdmin() {
  // Mode test (réglé dans le studio) : seulement pour l'admin connecté. Les clients paient toujours.
  const { testMode } = await getSales();
  return <WeddingComposer test={testMode && (await isAdmin())} />;
}

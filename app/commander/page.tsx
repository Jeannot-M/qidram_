import type { Metadata } from "next";
import WeddingComposer from "@/components/wedding/WeddingComposer";
import { isAdmin } from "@/lib/admin-auth";
import { getSales } from "@/lib/book/keys";
import { BRAND } from "@/lib/config";

export const metadata: Metadata = {
  title: `Commander ma vidéo · ${BRAND}`,
};

export default async function Commander() {
  // Mode test (réglé dans le studio) : seulement pour l'admin connecté. Les clients paient toujours.
  const { testMode } = await getSales();
  return <WeddingComposer test={testMode && (await isAdmin())} />;
}

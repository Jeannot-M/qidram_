import type { Metadata } from "next";
import WeddingComposer from "@/components/wedding/WeddingComposer";
import { BRAND } from "@/lib/config";

export const metadata: Metadata = {
  title: `Commander ma vidéo · ${BRAND}`,
};

/** La commande des clients, prête d'avance. L'admin connecté reçoit ./essai, qui connaît le mode test (voir proxy.ts). */
export default function Commander() {
  return <WeddingComposer />;
}

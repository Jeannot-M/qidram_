import type { Metadata } from "next";
import WeddingComposer from "@/components/wedding/WeddingComposer";
import { BRAND } from "@/lib/config";

export const metadata: Metadata = {
  title: `Commander ma vidéo · ${BRAND}`,
};

export default function Commander() {
  return <WeddingComposer />;
}

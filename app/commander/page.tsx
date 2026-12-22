import type { Metadata } from "next";
import "../home.css";
import StoryForm from "@/components/StoryForm";
import { BRAND } from "@/lib/config";

export const metadata: Metadata = {
  title: `Commander ma vidéo · ${BRAND}`,
};

export default function Commander() {
  return (
    <main>
      <StoryForm page />
    </main>
  );
}

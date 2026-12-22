import type { Metadata } from "next";
import SuiviLookup from "@/components/SuiviLookup";

export const metadata: Metadata = {
  title: "Suivre ma vidéo · Qidram",
  description: "Suivez l'avancement de votre vidéo Qidram et téléchargez-la dès qu'elle est prête.",
};

export default function SuiviPage() {
  return (
    <main className="page">
      <SuiviLookup />
    </main>
  );
}

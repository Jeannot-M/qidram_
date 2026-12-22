import type { WeddingStage } from "@/lib/wedding/types";

export const WEDDING_LABEL: Record<WeddingStage, string> = {
  queued: "En attente",
  read: "Lecture de l’histoire",
  script: "Scénario en cours",
  pictures: "Fiches et lieux en cours",
  done: "Prêt à copier",
  failed: "Arrêté",
};

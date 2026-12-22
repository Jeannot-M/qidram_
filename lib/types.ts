import type { OldPlan, VideoFormat } from "./config";
import type { BookJob, BookSpec } from "./book/types";
import type { WeddingJob } from "./wedding/types";

export type OrderStatus =
  | "awaiting_payment" // envoyée, paiement pas encore confirmé
  | "failed" // paiement refusé ou annulé
  | "paid" // payée, dans la file
  | "in_production" // en création
  | "delivered"; // vidéo livrée

export type Order = {
  id: string;
  /** "book" : livre pour enfant. Absent : vidéo (les commandes d'avant). */
  kind?: "video" | "book";
  number: string; // "MS-0042"
  createdAt: string;
  paidAt?: string;
  status: OrderStatus;
  seconds?: number; // durée choisie
  /** Format du film (vidéo). Absent : 16:9 (les commandes d'avant). */
  format?: VideoFormat;
  plan?: OldPlan; // commandes d'avant la durée libre
  price: number; // USD
  names: { a: string; b: string };
  photos: { a: string; b: string; couple: string }; // noms de fichiers
  story: string;
  payPhone: string; // 243XXXXXXXXX
  payment: {
    attempts: number;
    reference: string;
    orderNumber?: string;
    providerReference?: string;
    mock?: boolean;
    /** Commande passée en mode test par l'admin : aucun paiement. */
    test?: boolean;
    failReason?: "cancelled" | "declined" | "mismatch";
  };
  videoUrl?: string;
  note?: string;
  /** Livre pour enfant : ce que le parent a choisi, puis le travail du moteur. */
  book?: BookSpec;
  job?: BookJob;
  /** Vidéo : fiches personnages et prompts préparés automatiquement après le paiement. */
  wedding?: WeddingJob;
};

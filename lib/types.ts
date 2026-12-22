import type { OldPlan } from "./config";

export type OrderStatus =
  | "awaiting_payment" // envoyée, paiement pas encore confirmé
  | "failed" // paiement refusé ou annulé
  | "paid" // payée, dans la file
  | "in_production" // en création
  | "delivered"; // vidéo livrée

export type Order = {
  id: string;
  number: string; // "MS-0042"
  createdAt: string;
  paidAt?: string;
  status: OrderStatus;
  seconds?: number; // durée choisie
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
    failReason?: "cancelled" | "declined" | "mismatch";
  };
  videoUrl?: string;
  note?: string;
};

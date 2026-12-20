import type { PlanId } from "./config";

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
  plan: PlanId;
  price: number; // USD
  names: { a: string; b: string };
  photos: { a: string; b: string; couple: string }; // noms de fichiers
  story: string; // peut être vide s'il y a un vocal
  voice?: { file: string; seconds: number };
  payPhone: string; // 243XXXXXXXXX
  payment: {
    attempts: number;
    reference: string;
    orderNumber?: string;
    providerReference?: string;
    mock?: boolean;
  };
  videoUrl?: string;
  note?: string;
};

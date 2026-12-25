import type { Metadata } from "next";
import Gateway from "@/components/Gateway";

export const metadata: Metadata = {
  title: "Qidram : votre histoire, en film ou en livre",
  description: "Le film de votre histoire d’amour, ou un livre illustré dont votre enfant est le héros. Fait à partir de vos photos et de vos mots.",
  alternates: { canonical: "https://qidram.com/" },
};

export default function Home() {
  return <Gateway first="movie" />;
}

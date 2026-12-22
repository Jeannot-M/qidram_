import { Fraunces } from "next/font/google";
import "./livre.css";
import "./composer.css";

const serif = Fraunces({
  subsets: ["latin"],
  weight: ["500", "600"],
  style: ["normal", "italic"],
  variable: "--font-tale",
  display: "swap",
});

export default function LivreLayout({ children }: { children: React.ReactNode }) {
  return <div className={`${serif.variable} tale-root`}>{children}</div>;
}

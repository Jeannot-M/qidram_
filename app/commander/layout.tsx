import { Fraunces } from "next/font/google";
import "../livre/composer.css";
import "./commander.css";

const serif = Fraunces({
  subsets: ["latin"],
  weight: ["500", "600"],
  style: ["normal", "italic"],
  variable: "--font-tale",
  display: "swap",
});

export default function CommanderLayout({ children }: { children: React.ReactNode }) {
  return <div className={`${serif.variable} tale-root wz-root`}>{children}</div>;
}

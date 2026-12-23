import "./livre.css";
import "./composer.css";

export default function LivreLayout({ children }: { children: React.ReactNode }) {
  return <div className={`tale-root`}>{children}</div>;
}

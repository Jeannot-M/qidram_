import "../livre/composer.css";
import "./commander.css";

export default function CommanderLayout({ children }: { children: React.ReactNode }) {
  return <div className={`tale-root wz-root`}>{children}</div>;
}

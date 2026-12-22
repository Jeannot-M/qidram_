import Link from "next/link";
import { BRAND } from "@/lib/config";

export function BrandMark() {
  return (
    <span className="brand__mark" aria-hidden="true">
      <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
        <path d="M5.2 3.6c0-.72.78-1.17 1.4-.81l6.4 3.7a.93.93 0 0 1 0 1.62l-6.4 3.7a.93.93 0 0 1-1.4-.81V3.6Z" fill="currentColor" />
      </svg>
    </span>
  );
}

export default function Topbar() {
  return (
    <div className="topbar">
      <Link href="/" className="brand">
        <BrandMark />
        <span>{BRAND}</span>
      </Link>
      <Link href="/suivi" className="topbar__link">
        Ma commande
      </Link>
    </div>
  );
}

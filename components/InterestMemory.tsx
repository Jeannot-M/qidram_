"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { INTEREST_COOKIE, VISIT_MAX_AGE, type Interest } from "@/lib/visit";

/** Retient l'offre vraiment ouverte (film ou livre) : l'accueil la montre en premier. */
export default function InterestMemory() {
  const path = usePathname();
  useEffect(() => {
    const seen: Interest | undefined = path.startsWith("/livre")
      ? "book"
      : path.startsWith("/film") || path.startsWith("/commander")
        ? "movie"
        : undefined;
    if (seen) document.cookie = `${INTEREST_COOKIE}=${seen}; Path=/; Max-Age=${VISIT_MAX_AGE}; SameSite=Lax`;
  }, [path]);
  return null;
}

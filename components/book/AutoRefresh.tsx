"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Recharge la page toutes les quelques secondes tant qu'un livre se fabrique. */
export default function AutoRefresh({ on, every = 5000 }: { on: boolean; every?: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => router.refresh(), every);
    return () => clearInterval(t);
  }, [on, every, router]);
  return null;
}

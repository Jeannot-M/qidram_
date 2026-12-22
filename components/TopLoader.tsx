"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/**
 * Une fine barre en haut de l'écran : elle avance dès qu'on clique un lien ou qu'on envoie un formulaire,
 * et se termine quand la page ou l'action a répondu. Les mises à jour automatiques du studio ne l'allument pas.
 */
export default function TopLoader() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [state, setState] = useState<"idle" | "run" | "end">("idle");
  const actions = useRef(0);
  const navigating = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const start = () => {
    clearTimeout(timer.current);
    setState("run");
  };
  const finish = () => {
    if (navigating.current || actions.current > 0) return;
    setState((s) => (s === "run" ? "end" : s));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 400);
  };

  // La page a changé : la navigation est finie.
  useEffect(() => {
    navigating.current = false;
    finish();
  }, [pathname, search]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element).closest?.("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      navigating.current = true;
      start();
    };
    const onSubmit = (e: SubmitEvent) => {
      // Laisse les confirm() et validations annuler d'abord.
      setTimeout(() => !e.defaultPrevented && start(), 0);
    };

    // Les actions serveur (boutons, formulaires) passent par fetch avec l'en-tête Next-Action.
    const original = window.fetch;
    window.fetch = async (...args: Parameters<typeof fetch>) => {
      const init = args[1];
      const headers = new Headers(init?.headers ?? (args[0] instanceof Request ? args[0].headers : undefined));
      if (!headers.has("next-action")) return original(...args);
      actions.current++;
      start();
      try {
        return await original(...args);
      } finally {
        actions.current--;
        finish();
      }
    };

    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    return () => {
      window.fetch = original;
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
    };
  }, []);

  // Filet de sécurité : la barre ne reste jamais bloquée.
  useEffect(() => {
    if (state !== "run") return;
    const t = setTimeout(() => {
      navigating.current = false;
      actions.current = 0;
      finish();
    }, 20000);
    return () => clearTimeout(t);
  }, [state]);

  return <div className="toploader" data-state={state} role="progressbar" aria-hidden={state === "idle"} aria-label="Chargement" />;
}

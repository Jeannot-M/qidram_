"use client";

import { useEffect, useSyncExternalStore, type ReactNode } from "react";

const EVENT = "side-panel";
const subscribe = (fn: () => void) => {
  window.addEventListener(EVENT, fn);
  window.addEventListener("storage", fn);
  return () => {
    window.removeEventListener(EVENT, fn);
    window.removeEventListener("storage", fn);
  };
};
const save = (id: string, open: boolean) => {
  localStorage.setItem(`panel-${id}`, open ? "open" : "closed");
  window.dispatchEvent(new Event(EVENT));
};

/** Un panneau latéral à droite, replié par défaut ; si on l'ouvre, il le reste d'une visite à l'autre. */
export default function SidePanel({
  id,
  title,
  icon,
  children,
}: {
  id: string;
  title: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  const open = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(`panel-${id}`) === "open",
    () => false,
  );

  // Un lien vers #id rouvre le panneau.
  useEffect(() => {
    const fromHash = () => {
      if (location.hash === `#${id}`) save(id, true);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [id]);

  const toggle = () => save(id, !open);

  return (
    <aside id={id} className="sp" data-open={open} aria-label={title}>
      <button
        type="button"
        className="sp__toggle"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={`${id}-body`}
        title={open ? "Replier le panneau" : `Ouvrir : ${title}`}
      >
        <span className="sp__icon" aria-hidden="true">
          {icon}
        </span>
        <span className="sp__title">{title}</span>
        <svg
          className="sp__chev"
          viewBox="0 0 24 24"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M9 6l6 6-6 6" />
        </svg>
      </button>
      <div id={`${id}-body`} className="sp__body" hidden={!open}>
        {children}
      </div>
    </aside>
  );
}

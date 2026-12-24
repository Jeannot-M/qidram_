// Icônes dessinées pour la commande Qidram : un trait fin et arrondi, sur une grille de 24.
// Une seule famille de traits, pour que les occasions, les lieux et les styles se répondent.

const P = {
  // Occasions
  rings: (
    <>
      <circle cx="9" cy="14" r="5.5" />
      <circle cx="15" cy="14" r="5.5" />
      <path d="M13 5.2 15 3l2 2.2-2 1.9z" />
    </>
  ),
  families: (
    <>
      <path d="M2.5 11 7 7l4.5 4v8h-9z" />
      <path d="M12.5 11 17 7l4.5 4v8h-9z" />
      <path d="M12 15.8c-.9-.8-2.2-.6-2.2.5 0 .9 1.3 1.6 2.2 2.3.9-.7 2.2-1.4 2.2-2.3 0-1.1-1.3-1.3-2.2-.5z" />
    </>
  ),
  toast: (
    <>
      <path d="m4.6 4 5.2 1.4-1 4.4a2.7 2.7 0 0 1-5.3-1.4z" />
      <path d="M6.4 12.6 5.2 18.6M3 18l4.4 1.2" />
      <path d="m19.4 4-5.2 1.4 1 4.4a2.7 2.7 0 0 0 5.3-1.4z" />
      <path d="m17.6 12.6 1.2 6M21 18l-4.4 1.2" />
      <path d="M12 2.5v2M10.3 3.2l.7.8M13.7 3.2l-.7.8" />
    </>
  ),
  letter: (
    <>
      <rect x="3" y="6" width="18" height="13" rx="2" />
      <path d="m3.5 7 8.5 6.5L20.5 7" />
      <path d="M12 19.6c-1.3-1-2.8-1.8-2.8-3.1 0-1.4 1.7-1.7 2.8-.7 1.1-1 2.8-.7 2.8.7 0 1.3-1.5 2.1-2.8 3.1z" />
    </>
  ),
  cake: (
    <>
      <path d="M4 13h16v7H4z" />
      <path d="M4 16.3c1.3 1 2.7 1 4 0s2.7-1 4 0 2.7 1 4 0 2.7-1 4 0" />
      <path d="M6 13v-2.5h12V13" />
      <path d="M12 10.5V7.5" />
      <path d="M12 3.5c.9 1 1.2 1.8.8 2.6-.3.5-1.3.5-1.6 0-.4-.8-.1-1.6.8-2.6z" />
    </>
  ),
  book: (
    <>
      <path d="M12 6.5C10 5 7 4.6 3.5 5.2v13c3.5-.6 6.5-.2 8.5 1.3 2-1.5 5-1.9 8.5-1.3v-13C17 4.6 14 5 12 6.5z" />
      <path d="M12 6.5v13" />
      <path d="M7.8 11.6c-.6-.6-1.6-.4-1.6.4 0 .6.9 1.1 1.6 1.6.7-.5 1.6-1 1.6-1.6 0-.8-1-1-1.6-.4z" />
    </>
  ),
  // Lieux de rencontre
  cap: (
    <>
      <path d="m2.5 9.5 9.5-4.5 9.5 4.5-9.5 4.5z" />
      <path d="M6.5 11.6v4c1.4 1.5 3.3 2.2 5.5 2.2s4.1-.7 5.5-2.2v-4" />
      <path d="M21.5 9.5v5" />
    </>
  ),
  church: (
    <>
      <path d="M12 2.5v4M10.3 4h3.4" />
      <path d="m6.5 11.5 5.5-5 5.5 5V21h-11z" />
      <path d="M10 21v-4a2 2 0 0 1 4 0v4" />
      <path d="M3.5 21h17" />
    </>
  ),
  case: (
    <>
      <rect x="3" y="7.5" width="18" height="12" rx="2" />
      <path d="M9 7.5V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v1.5" />
      <path d="M3 12.5h18M10.5 12.5v1.5h3v-1.5" />
    </>
  ),
  friends: (
    <>
      <circle cx="8.5" cy="8" r="3" />
      <circle cx="16.5" cy="9" r="2.5" />
      <path d="M3 19.5c.4-3.3 2.6-5.3 5.5-5.3s5.1 2 5.5 5.3" />
      <path d="M14.2 14.6c.7-.3 1.5-.5 2.3-.5 2.5 0 4.2 1.7 4.5 4.6" />
    </>
  ),
  street: (
    <>
      <path d="M6 21V5.5A2.5 2.5 0 0 1 8.5 3h1" />
      <path d="M8 3h3.5l-.8 2.5H8.8z" />
      <path d="M13 21v-7.5l4-3 4 3V21" />
      <path d="M2.5 21h19M16 21v-3.5h2V21" />
    </>
  ),
  chat: (
    <>
      <path d="M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-9l-4.5 3.5v-3.5H4A1.5 1.5 0 0 1 2.5 16V7A1.5 1.5 0 0 1 4 5.5z" />
      <path d="M12 14.5c-1.3-1-2.7-1.7-2.7-2.9 0-1.3 1.6-1.6 2.7-.7 1.1-.9 2.7-.6 2.7.7 0 1.2-1.4 1.9-2.7 2.9z" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.3" />
    </>
  ),
  // Rendu du film
  camera: (
    <>
      <path d="M3.5 8.5A1.5 1.5 0 0 1 5 7h2.6l1.6-2.2h5.6L16.4 7H19a1.5 1.5 0 0 1 1.5 1.5v9.5A1.5 1.5 0 0 1 19 19.5H5A1.5 1.5 0 0 1 3.5 18z" />
      <circle cx="12" cy="13" r="3.6" />
      <circle cx="17.3" cy="9.6" r=".6" />
    </>
  ),
  wand: (
    <>
      <path d="m4 20 10.5-10.5" />
      <path d="m13 8 3 3" />
      <path d="M17.5 2.8v3.4M15.8 4.5h3.4M20.3 8.6v2.2M19.2 9.7h2.2M9.5 3.5v2M8.5 4.5h2" />
    </>
  ),
  // Styles de film
  clap: (
    <>
      <path d="M3.5 10.5h17V19a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19z" />
      <path d="m3.2 10.2-.6-3a1 1 0 0 1 .8-1.2l14.3-2.7a1 1 0 0 1 1.2.8l.5 2.6z" />
      <path d="m7.4 5.6 2.5 3.3M12.3 4.7l2.5 3.3" />
    </>
  ),
  heart: (
    <path d="M12 20c-4-3-8.5-6-8.5-10.2A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 8.5 2.4C20.5 14 16 17 12 20z" />
  ),
  dusk: (
    <>
      <path d="M6.5 15.5a5.5 5.5 0 0 1 11 0" />
      <path d="M2.5 15.5h19M5 19h14M8.5 22h7" />
      <path d="M12 4v3M5.2 7.2l2 2M18.8 7.2l-2 2" />
    </>
  ),
  confetti: (
    <>
      <path d="m3.5 20.5 4.6-12.4 7.8 7.8z" />
      <path d="M14 3.5c.3 1.6-.2 2.8-1.5 3.6M20.5 10c-1.6-.3-2.8.2-3.6 1.5" />
      <circle cx="17" cy="5" r=".9" />
      <circle cx="20" cy="7.5" r=".9" />
      <circle cx="11" cy="3" r=".9" />
    </>
  ),
  // Qui offre
  gift: (
    <>
      <rect x="3.5" y="9" width="17" height="11.5" rx="1.5" />
      <path d="M2.5 9h19M12 9v11.5" />
      <path d="M12 9c-1.5-3.8-5.5-4.6-5.5-2.3C6.5 8.4 9 9 12 9zm0 0c1.5-3.8 5.5-4.6 5.5-2.3C17.5 8.4 15 9 12 9z" />
    </>
  ),
  couple: (
    <>
      <circle cx="8" cy="7.5" r="2.8" />
      <circle cx="16" cy="7.5" r="2.8" />
      <path d="M3 19.5c.3-3.4 2.3-5.4 5-5.4 1.6 0 2.9.7 4 2 1.1-1.3 2.4-2 4-2 2.7 0 4.7 2 5 5.4" />
    </>
  ),
} as const;

export type IconName = keyof typeof P;

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {P[name]}
    </svg>
  );
}

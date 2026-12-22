"use client";

import { useEffect, useState } from "react";

/** Une coupure de connexion (base de données lente, réseau) ne bloque plus l'admin : on réessaie tout seul. */
export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const network = /fetch failed|timeout|network|ECONN|ETIMEDOUT/i.test(error.message);
  const [left, setLeft] = useState(network ? 8 : 0);

  useEffect(() => {
    if (!network) return;
    if (left <= 0) {
      reset();
      return;
    }
    const t = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [left, network, reset]);

  return (
    <main className="admin-error">
      <h1>{network ? "La connexion est lente" : "Un problème est survenu"}</h1>
      <p>
        {network
          ? `La base de données n’a pas répondu à temps. Nouvel essai dans ${left} s…`
          : "La page n’a pas pu se charger. Réessayez ; si cela continue, regardez le journal du site."}
      </p>
      <button className="sx__btn" onClick={() => (setLeft(network ? 8 : 0), reset())}>
        Réessayer maintenant
      </button>
    </main>
  );
}

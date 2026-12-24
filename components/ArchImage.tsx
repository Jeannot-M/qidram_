"use client";

import { useCallback, useState, type ImgHTMLAttributes } from "react";

/** Image d'arche de l'accueil : elle se dévoile en fondu une fois chargée, au lieu d'apparaître d'un coup. */
export default function ArchImage(props: ImgHTMLAttributes<HTMLImageElement>) {
  const [loaded, setLoaded] = useState(false);
  // Image déjà en cache : elle est complète avant même que React écoute « load ».
  const ref = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth > 0) setLoaded(true);
  }, []);

  return (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img {...props} ref={ref} onLoad={() => setLoaded(true)} data-loaded={loaded ? "" : undefined} />
  );
}

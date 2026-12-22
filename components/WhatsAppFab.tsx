import { WHATSAPP } from "@/lib/config";
import WhatsAppIcon from "./WhatsAppIcon";

/** Bouton WhatsApp fixé en bas à droite. Caché tant qu'aucun numéro n'est réglé. */
export default function WhatsAppFab() {
  if (!WHATSAPP) return null;
  const href = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent("Bonjour Qidram, j’ai une question.")}`;
  return (
    <a className="wa-fab" href={href} target="_blank" rel="noopener noreferrer" aria-label="Nous écrire sur WhatsApp">
      <WhatsAppIcon />
    </a>
  );
}

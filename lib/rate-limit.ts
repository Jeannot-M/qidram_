import "server-only";

const HOUR = 60 * 60 * 1000;

/**
 * Adresse du client. On prend la DERNIÈRE entrée de x-forwarded-for : c'est celle ajoutée
 * par le proxy de l'hébergeur. La première peut être inventée par le client.
 */
export function clientIp(headers: Headers): string {
  const chain = (headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return chain.at(-1) || headers.get("x-real-ip") || "local";
}

/** Limite simple par adresse IP et par heure, en mémoire. Renvoie true si la limite est dépassée. */
export function rateLimiter(maxPerHour: number) {
  const hits = new Map<string, number[]>();
  return (headers: Headers) => {
    const ip = clientIp(headers);
    const now = Date.now();
    if (hits.size > 10000) {
      for (const [key, times] of hits) if (!times.some((t) => now - t < HOUR)) hits.delete(key);
    }
    const recent = (hits.get(ip) ?? []).filter((t) => now - t < HOUR);
    recent.push(now);
    hits.set(ip, recent);
    return recent.length > maxPerHour;
  };
}

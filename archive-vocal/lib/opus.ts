/**
 * Transforme un vocal WebM/Opus (Chrome, Android, iPhone récents) en morceaux Ogg/Opus.
 * Le son n'est pas réencodé : on change seulement l'emballage, donc aucune perte.
 * DeepSeek n'accepte que 120 s par envoi : on coupe avant, là où la voix est la plus basse.
 */
type Packet = { data: Buffer; samples: number }; // samples à 48 kHz

const RATE = 48000;

/** Entier EBML. Renvoie [valeur, octets lus] ; valeur -1 = taille inconnue (enregistrement en direct). */
function vint(b: Buffer, at: number, keepMarker: boolean): [number, number] {
  const first = b[at];
  if (!first) throw new Error("WebM illisible");
  const len = Math.clz32(first) - 23;
  if (at + len > b.length) throw new Error("WebM tronqué");
  let value = keepMarker ? first : first & (0xff >> len);
  let allOnes = (first & (0xff >> len)) === 0xff >> len;
  for (let i = 1; i < len; i++) {
    value = value * 256 + b[at + i];
    allOnes &&= b[at + i] === 0xff;
  }
  return [!keepMarker && allOnes ? -1 : value, len];
}

// Segment, Cluster, Tracks, TrackEntry, BlockGroup : on entre dedans, le reste est sauté.
const CONTAINERS = new Set([0x18538067, 0x1f43b675, 0x1654ae6b, 0xae, 0xa0]);

/** Durée d'un paquet Opus, lue dans son premier octet (RFC 6716, §3.1). */
function packetSamples(p: Buffer): number {
  const config = p[0] >> 3;
  const frame =
    config < 12 ? [480, 960, 1920, 2880][config & 3] : config < 16 ? [480, 960][config & 1] : [120, 240, 480, 960][config & 3];
  const code = p[0] & 3;
  return frame * (code === 0 ? 1 : code < 3 ? 2 : (p[1] ?? 0) & 0x3f);
}

function readWebm(b: Buffer): { head: Buffer; packets: Packet[] } {
  let head: Buffer | undefined;
  const packets: Packet[] = [];
  let at = 0;
  while (at < b.length) {
    let id: number, size: number, n: number;
    try {
      [id, n] = vint(b, at, true);
      at += n;
      [size, n] = vint(b, at, false);
      at += n;
    } catch (e) {
      if (packets.length) break; // fin coupée : on garde ce qui est lisible
      throw e;
    }
    if (CONTAINERS.has(id)) continue;
    if (size < 0 || at + size > b.length) break;
    const body = b.subarray(at, at + size);
    at += size;
    if (id === 0x63a2 && body.subarray(0, 8).toString() === "OpusHead") head = body;
    if (id === 0xa3 || id === 0xa1) {
      const start = vint(body, 0, false)[1] + 3;
      if (body[start - 1] & 0x06) throw new Error("Paquets groupés non gérés");
      const data = body.subarray(start);
      if (data.length) packets.push({ data, samples: packetSamples(data) });
    }
  }
  if (!head || !packets.length) throw new Error("Pas de son Opus");
  return { head, packets };
}

const CRC = Array.from({ length: 256 }, (_, i) => {
  let r = i << 24;
  for (let k = 0; k < 8; k++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1;
  return r >>> 0;
});

function oggPage(packets: Buffer[], seq: number, granule: number, flags: number): Buffer {
  const lacing = packets.flatMap((p) => [...Array<number>(Math.floor(p.length / 255)).fill(255), p.length % 255]);
  const h = Buffer.alloc(27);
  h.write("OggS", 0);
  h[5] = flags;
  h.writeBigUInt64LE(BigInt(granule), 6);
  h.writeUInt32LE(1, 14);
  h.writeUInt32LE(seq, 18);
  h[26] = lacing.length;
  const page = Buffer.concat([h, Buffer.from(lacing), ...packets]);
  let crc = 0;
  for (const byte of page) crc = ((crc << 8) ^ CRC[((crc >>> 24) ^ byte) & 0xff]) >>> 0;
  page.writeUInt32LE(crc, 22);
  return page;
}

function writeOgg(head: Buffer, packets: Packet[]): Buffer {
  const tags = Buffer.concat([Buffer.from("OpusTags"), Buffer.from([4, 0, 0, 0]), Buffer.from("melo"), Buffer.alloc(4)]);
  const pages = [oggPage([head], 0, 0, 2), oggPage([tags], 1, 0, 0)];
  let granule = 0;
  let batch: Buffer[] = [];
  let segments = 0;
  packets.forEach((p, i) => {
    batch.push(p.data);
    segments += Math.floor(p.data.length / 255) + 1;
    granule += p.samples;
    const last = i === packets.length - 1;
    const next = last ? 0 : Math.floor(packets[i + 1].data.length / 255) + 1;
    if (last || batch.length >= 50 || segments + next > 255) {
      pages.push(oggPage(batch, pages.length, granule, last ? 4 : 0));
      batch = [];
      segments = 0;
    }
  });
  return Buffer.concat(pages);
}

/**
 * Coupe en morceaux de `max` secondes au plus, dans le moment le plus calme des 15 dernières.
 * Chaque morceau existe seul et avec l'amorce devant.
 */
export function webmToOggChunks(webm: Buffer, amorce: Buffer, max = 110): { plain: Buffer; primed: Buffer }[] {
  const { head, packets } = readWebm(webm);
  const intro = readWebm(amorce).packets;
  const out: { plain: Buffer; primed: Buffer }[] = [];
  let from = 0;
  while (from < packets.length) {
    let end = from;
    let total = 0;
    let search = -1;
    while (end < packets.length && total + packets[end].samples <= max * RATE) {
      total += packets[end++].samples;
      if (search < 0 && total >= (max - 15) * RATE) search = end;
    }
    if (end === from) throw new Error("Paquet trop long");
    if (end < packets.length && search > 0) {
      // Un silence donne de petits paquets : on cherche les 10 voisins les plus légers.
      let best = Infinity;
      let cut = end;
      for (let i = search + 5; i <= end - 5; i++) {
        let weight = 0;
        for (let k = i - 5; k < i + 5; k++) weight += packets[k].data.length;
        if (weight < best) [best, cut] = [weight, i];
      }
      end = cut;
    }
    const part = packets.slice(from, end);
    out.push({ plain: writeOgg(head, part), primed: writeOgg(head, [...intro, ...part]) });
    from = end;
  }
  return out;
}

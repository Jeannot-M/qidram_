import "server-only";
import { promises as fs } from "fs";
import path from "path";
import fontkit from "@pdf-lib/fontkit";
import {
  PDFDocument,
  appendBezierCurve,
  clip,
  closePath,
  endPath,
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
  type RGB,
} from "pdf-lib";
import { PAGE_PT, coverStyleOf, themeOf } from "./config";
import type { BookSpec, Story } from "./types";

/**
 * Mise en page de l'album : carré 21 × 21 cm, 24 pages.
 * Couverture, page de garde, 10 doubles pages (texte à gauche, image à droite), « Fin », 4e de couverture.
 */

const W = PAGE_PT;
const M = 54; // marge intérieure (≈ 19 mm), loin de la reliure et de la coupe

const ROSE = rgb(0.847, 0.106, 0.376);
const INK = rgb(0.2, 0.05, 0.13);
const MUTED = rgb(0.42, 0.27, 0.34);
const WHITE = rgb(1, 1, 1);

type Fonts = { text: PDFFont; textBold: PDFFont; italic: PDFFont; title: PDFFont };

async function loadFonts(doc: PDFDocument): Promise<Fonts> {
  doc.registerFontkit(fontkit);
  const dir = path.join(process.cwd(), "lib", "book", "fonts");
  const read = (f: string) => fs.readFile(path.join(dir, f));
  // Alegreya : une police dessinée pour la littérature, chaleureuse et très lisible à voix haute.
  // Fraunces : douce et un peu malicieuse, pour les titres et les lettrines.
  const [a, b, c, d] = await Promise.all([
    read("Alegreya-Regular.ttf"),
    read("Alegreya-Bold.ttf"),
    read("Alegreya-Italic.ttf"),
    read("Fraunces-SemiBold.ttf"),
  ]);
  return {
    text: await doc.embedFont(a, { subset: true }),
    textBold: await doc.embedFont(b, { subset: true }),
    italic: await doc.embedFont(c, { subset: true }),
    title: await doc.embedFont(d, { subset: true }),
  };
}

/** Coupe un texte en lignes qui tiennent dans `width`. */
function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const para of text.split(/\n+/)) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= width || !line) line = next;
      else {
        lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

/** Écrit un bloc centré ; réduit la taille jusqu'à ce qu'il tienne. */
function centeredBlock(
  page: PDFPage,
  text: string,
  o: { font: PDFFont; size: number; min: number; width: number; height: number; cx: number; cy: number; color: RGB; leading?: number },
) {
  let size = o.size;
  let lines = wrap(text, o.font, size, o.width);
  const lh = () => size * (o.leading ?? 1.42);
  while (lines.length * lh() > o.height && size > o.min) {
    size -= 1;
    lines = wrap(text, o.font, size, o.width);
  }
  const total = lines.length * lh();
  let y = o.cy + total / 2 - size;
  for (const line of lines) {
    const w = o.font.widthOfTextAtSize(line, size);
    page.drawText(line, { x: o.cx - w / 2, y, size, font: o.font, color: o.color });
    y -= lh();
  }
}

/** Rectangle aux coins arrondis. */
function roundRect(page: PDFPage, x: number, y: number, w: number, h: number, r: number, color: RGB, opacity = 1) {
  const p = `M ${r} 0 H ${w - r} A ${r} ${r} 0 0 1 ${w} ${r} V ${h - r} A ${r} ${r} 0 0 1 ${w - r} ${h} H ${r} A ${r} ${r} 0 0 1 0 ${h - r} V ${r} A ${r} ${r} 0 0 1 ${r} 0 Z`;
  // drawSvgPath place l'origine du chemin en haut à gauche
  page.drawSvgPath(p, { x, y: y + h, color, opacity, borderWidth: 0 });
}

/** Petite étoile à cinq branches. */
function star(page: PDFPage, cx: number, cy: number, r: number, color: RGB, opacity = 1) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    pts.push(`${(r + Math.cos(a) * rr).toFixed(2)} ${(r + Math.sin(a) * rr).toFixed(2)}`);
  }
  page.drawSvgPath(`M ${pts.join(" L ")} Z`, { x: cx - r, y: cy + r, color, opacity, borderWidth: 0 });
}

/** Illustration d'exemple dessinée (mode démo, sans fournisseur d'images). */
function demoArt(page: PDFPage, spec: BookSpec, seed: number, fonts: Fonts, label = true) {
  const t = themeOf(spec.theme);
  const sky = rgb(...t.sky);
  const ground = rgb(...t.ground);
  page.drawRectangle({ x: 0, y: 0, width: W, height: W, color: sky });
  const sunX = 120 + ((seed * 97) % 360);
  page.drawCircle({ x: sunX, y: W - 150, size: 58, color: rgb(1, 0.86, 0.45), opacity: 0.95 });
  for (let i = 0; i < 9; i++) {
    star(page, 40 + ((i * 131 + seed * 53) % (W - 80)), W - 40 - ((i * 71 + seed * 29) % 170), 6 + (i % 3) * 3, WHITE, 0.8);
  }
  page.drawEllipse({ x: W * 0.25, y: 40, xScale: W * 0.55, yScale: 170, color: ground, opacity: 0.75 });
  page.drawEllipse({ x: W * 0.85, y: 10, xScale: W * 0.5, yScale: 150, color: ground });
  // le héros, en silhouette ronde
  const hx = W * 0.42 + ((seed * 37) % 90);
  page.drawCircle({ x: hx, y: 238, size: 34, color: rgb(0.45, 0.28, 0.2) });
  roundRect(page, hx - 36, 120, 72, 92, 30, ROSE);
  if (label) {
    const s = "Illustration d’exemple";
    const w = fonts.textBold.widthOfTextAtSize(s, 11);
    roundRect(page, W / 2 - w / 2 - 12, 22, w + 24, 26, 13, WHITE, 0.85);
    page.drawText(s, { x: W / 2 - w / 2, y: 30, size: 11, font: fonts.textBold, color: MUTED });
  }
}

/** Taille du texte selon l'âge : grand pour les petits. */
function textSize(age: number) {
  if (age <= 4) return 26;
  if (age <= 7) return 21;
  return 18;
}

const PAPER = rgb(1, 0.984, 0.953);

/** Coupe un paragraphe ; les `narrow` premières lignes sont plus étroites (place de la lettrine). */
function wrapPara(text: string, font: PDFFont, size: number, width: number, narrow = 0, inset = 0): string[] {
  const lines: string[] = [];
  let line = "";
  const max = () => (lines.length < narrow ? width - inset : width);
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= max() || !line) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Regroupe le texte en vrais paragraphes : les phrases du récit vont ensemble,
 * chaque réplique (de « à ») a sa propre ligne. Au plus 3 paragraphes de récit.
 */
function paragraphs(text: string): string[] {
  const lines = text
    .replace(/\\n/g, "\n")
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const out: { text: string; speech: boolean }[] = [];
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    if (line.startsWith("«") || line.startsWith("—")) {
      // une réplique sur plusieurs lignes : on la recolle jusqu'au »
      while (line.startsWith("«") && !line.includes("»") && i + 1 < lines.length) line += ` ${lines[++i]}`;
      out.push({ text: line, speech: true });
    } else {
      const prev = out[out.length - 1];
      if (prev && !prev.speech) prev.text += ` ${line}`;
      else out.push({ text: line, speech: false });
    }
  }
  return out.map((p) => p.text);
}

/**
 * Une page de texte composée comme dans un vrai livre : papier crème, lettrine,
 * paragraphes aérés alignés à gauche, dialogues en italique, petit ornement.
 */
type Box = { x: number; y: number; w: number; h: number };

function storyText(page: PDFPage, text: string, fonts: Fonts, base: number, accent: RGB, box?: Box) {
  const area: Box = box ?? { x: M + 20, y: M + 35, w: W - 2 * M - 40, h: W - 2 * M - 70 };
  const paras = paragraphs(text);
  const width = area.w;
  const left = area.x;
  const midY = area.y + area.h / 2;

  for (let size = base; size >= 14; size--) {
    const lead = size * 1.5;
    const gap = size * 0.75;
    // lettrine : la première lettre du premier paragraphe (sauf s'il commence par un dialogue)
    const first = paras[0] ?? "";
    const capChar = /^[A-Za-zÀ-ÖØ-öø-ÿ]/.test(first) ? first[0] : "";
    const capSize = lead + size * 1.05;
    const capW = capChar ? fonts.title.widthOfTextAtSize(capChar, capSize) + size * 0.35 : 0;
    const blocks = paras.map((p, i) => {
      const dialogue = p.startsWith("«") || p.startsWith("—");
      const font = dialogue ? fonts.italic : fonts.text;
      const body = i === 0 && capChar ? p.slice(1) : p;
      return { font, lines: wrapPara(body, font, size, width, i === 0 && capChar ? 2 : 0, capW) };
    });
    const height = blocks.reduce((h, b) => h + b.lines.length * lead, 0) + gap * (blocks.length - 1);
    if (height > area.h && size > 14) continue;

    let y = midY + height / 2 - size * 0.85;
    blocks.forEach((b, bi) => {
      b.lines.forEach((ln, li) => {
        const indent = bi === 0 && li < 2 && capChar ? capW : 0;
        page.drawText(ln, { x: left + indent, y, size, font: b.font, color: INK });
        y -= lead;
      });
      y -= gap;
    });
    if (capChar) {
      const top = midY + height / 2 - size * 0.85 + size * 0.72;
      page.drawText(capChar, { x: left - 2, y: top - capSize * 0.72, size: capSize, font: fonts.title, color: accent });
    }
    // petit ornement au-dessus du texte (quand la page n'a pas de dessin)
    if (!box) {
      const oy = midY + height / 2 + size * 1.2;
      for (const dx of [-14, 0, 14]) page.drawCircle({ x: W / 2 + dx, y: oy, size: dx === 0 ? 2.6 : 1.8, color: accent, opacity: 0.55 });
    }
    break;
  }
}

/** Les façons de poser le texte et le petit dessin : elles changent d'une page à l'autre. */
const LAYOUTS = ["basDroite", "hautCentre", "cote", "basCentre", "coteGauche"] as const;
type Layout = (typeof LAYOUTS)[number];

function layoutFor(kind: Layout): { text: Box; spot: Box } {
  const inner = W - 2 * M;
  switch (kind) {
    case "basDroite": {
      const sz = W * 0.4;
      return { spot: { x: W - M - sz + 10, y: M - 6, w: sz, h: sz }, text: { x: M + 14, y: M + sz * 0.62, w: inner - 28, h: W - 2 * M - sz * 0.62 - 20 } };
    }
    case "hautCentre": {
      const sz = W * 0.36;
      return { spot: { x: (W - sz) / 2, y: W - M - sz + 8, w: sz, h: sz }, text: { x: M + 20, y: M + 30, w: inner - 40, h: W - 2 * M - sz - 40 } };
    }
    case "cote": {
      const sz = W * 0.38;
      return { spot: { x: W - M - sz + 14, y: (W - sz) / 2 - 10, w: sz, h: sz }, text: { x: M + 6, y: M + 30, w: inner * 0.56, h: W - 2 * M - 60 } };
    }
    case "coteGauche": {
      const sz = W * 0.38;
      return { spot: { x: M - 14, y: (W - sz) / 2 - 10, w: sz, h: sz }, text: { x: M + inner * 0.42, y: M + 30, w: inner * 0.58 - 6, h: W - 2 * M - 60 } };
    }
    default: {
      const sz = W * 0.34;
      return { spot: { x: (W - sz) / 2, y: M - 10, w: sz, h: sz }, text: { x: M + 20, y: M + sz + 10, w: inner - 40, h: W - 2 * M - sz - 30 } };
    }
  }
}

/** Pose un dessin dans sa case en gardant ses proportions. */
function drawFit(page: PDFPage, img: PDFImage, b: Box) {
  const r = Math.min(b.w / img.width, b.h / img.height);
  const w = img.width * r;
  const h = img.height * r;
  page.drawImage(img, { x: b.x + (b.w - w) / 2, y: b.y + (b.h - h) / 2, width: w, height: h });
}

/* ---------- Couvertures ---------- */

const mix = (c: [number, number, number], t: [number, number, number], k: number) =>
  rgb(c[0] + (t[0] - c[0]) * k, c[1] + (t[1] - c[1]) * k, c[2] + (t[2] - c[2]) * k);

/** Le plus grand corps de titre qui tient en `maxLines` lignes. */
function fitTitle(text: string, font: PDFFont, max: number, min: number, width: number, maxLines: number) {
  for (let size = max; size > min; size -= 2) {
    const lines = wrap(text, font, size, width);
    if (lines.length <= maxLines) return { size, lines };
  }
  return { size: min, lines: wrap(text, font, min, width) };
}

/** Texte en petites capitales espacées. */
function spaced(page: PDFPage, text: string, cx: number, y: number, size: number, font: PDFFont, color: RGB, track = 2.2, align: "center" | "left" = "center", opacity = 1) {
  const t = text.toUpperCase();
  const w = [...t].reduce((a, ch) => a + font.widthOfTextAtSize(ch, size) + track, -track);
  let x = align === "center" ? cx - w / 2 : cx;
  for (const ch of t) {
    page.drawText(ch, { x, y, size, font, color, opacity });
    x += font.widthOfTextAtSize(ch, size) + track;
  }
  return w;
}

/** Pose l'image en la recadrant pour remplir la case, en coupant ce qui dépasse. */
function drawCover(page: PDFPage, img: PDFImage, b: Box) {
  const r = Math.max(b.w / img.width, b.h / img.height);
  const w = img.width * r;
  const h = img.height * r;
  page.drawImage(img, { x: b.x + (b.w - w) / 2, y: b.y + (b.h - h) / 2, width: w, height: h });
}

/** Dessine l'image à l'intérieur d'une forme (arche ou cercle). */
function clipped(page: PDFPage, shape: "arch" | "circle" | "rect", b: Box, draw: () => void) {
  const k = 0.5523;
  const ops = [pushGraphicsState()];
  if (shape === "rect") {
    ops.push(moveTo(b.x, b.y), lineTo(b.x + b.w, b.y), lineTo(b.x + b.w, b.y + b.h), lineTo(b.x, b.y + b.h));
  } else if (shape === "circle") {
    const r = b.w / 2;
    const cx = b.x + r;
    const cy = b.y + r;
    ops.push(
      moveTo(cx + r, cy),
      appendBezierCurve(cx + r, cy + r * k, cx + r * k, cy + r, cx, cy + r),
      appendBezierCurve(cx - r * k, cy + r, cx - r, cy + r * k, cx - r, cy),
      appendBezierCurve(cx - r, cy - r * k, cx - r * k, cy - r, cx, cy - r),
      appendBezierCurve(cx + r * k, cy - r, cx + r, cy - r * k, cx + r, cy),
    );
  } else {
    const r = b.w / 2;
    const top = b.y + b.h - r;
    const cx = b.x + r;
    ops.push(
      moveTo(b.x, b.y),
      lineTo(b.x + b.w, b.y),
      lineTo(b.x + b.w, top),
      appendBezierCurve(b.x + b.w, top + r * k, cx + r * k, top + r, cx, top + r),
      appendBezierCurve(cx - r * k, top + r, b.x, top + r * k, b.x, top),
    );
  }
  ops.push(closePath(), clip(), endPath());
  page.pushOperators(...ops);
  draw();
  page.pushOperators(popGraphicsState());
}

async function coverPage(doc: PDFDocument, page: PDFPage, spec: BookSpec, story: Story, buf: Buffer | undefined, fonts: Fonts) {
  const style = coverStyleOf(story.title, spec.child);
  const theme = themeOf(spec.theme);
  const deep = mix(theme.ground, [0.08, 0.05, 0.1], 0.55); // couleur profonde tirée du thème
  const light = mix(theme.sky, [1, 0.98, 0.95], 0.7);
  const img = buf ? await embed(doc, buf) : undefined;
  const art = (b: Box) => (img ? drawCover(page, img, b) : demoArt(page, spec, 0, fonts, false));
  const byline = `Une histoire pour ${spec.child}`;
  const full: Box = { x: 0, y: 0, w: W, h: W };

  if (style === "affiche") {
    // Image pleine page, fondu sombre en bas, grand titre blanc aligné à gauche.
    art(full);
    const fade = W * 0.5;
    for (let i = 0; i < 40; i++) {
      const t = 1 - i / 40;
      page.drawRectangle({ x: 0, y: (fade / 40) * i, width: W, height: fade / 40 + 0.5, color: rgb(0.06, 0.03, 0.06), opacity: 0.78 * t ** 1.6 });
    }
    const t = fitTitle(story.title, fonts.title, 50, 30, W - 2 * M, 3);
    let y = M + 30 + (t.lines.length - 1) * t.size * 1.05;
    for (const line of t.lines) {
      page.drawText(line, { x: M, y, size: t.size, font: fonts.title, color: WHITE });
      y -= t.size * 1.05;
    }
    page.drawRectangle({ x: M, y: M + 14, width: 34, height: 2, color: rgb(1, 0.8, 0.3) });
    spaced(page, byline, M + 44, M + 10, 10, fonts.textBold, WHITE, 1.8, "left", 0.92);
    return;
  }

  if (style === "bandeau") {
    // Image pleine page, bandeau de couleur ondulé en haut avec le titre.
    art(full);
    const h = W * 0.3;
    const band = `M 0 0 H ${W} V ${h} C ${W * 0.72} ${h + 26} ${W * 0.3} ${h - 26} 0 ${h + 8} Z`;
    page.drawSvgPath(band, { x: 0, y: W, color: deep, borderWidth: 0 });
    spaced(page, byline, W / 2, W - 44, 10, fonts.textBold, rgb(1, 0.84, 0.45), 2);
    const t = fitTitle(story.title, fonts.title, 44, 26, W - 2 * M, 2);
    let y = W - 64 - t.size * 0.8;
    for (const line of t.lines) {
      page.drawText(line, { x: W / 2 - fonts.title.widthOfTextAtSize(line, t.size) / 2, y, size: t.size, font: fonts.title, color: WHITE });
      y -= t.size * 1.08;
    }
    return;
  }

  if (style === "cadre") {
    // Papier clair, titre au-dessus, illustration encadrée comme un tableau.
    page.drawRectangle({ x: 0, y: 0, width: W, height: W, color: light });
    const t = fitTitle(story.title, fonts.title, 40, 24, W - 2 * M - 20, 2);
    const titleH = t.lines.length * t.size * 1.08;
    let y = W - M - t.size * 0.8;
    for (const line of t.lines) {
      page.drawText(line, { x: W / 2 - fonts.title.widthOfTextAtSize(line, t.size) / 2, y, size: t.size, font: fonts.title, color: deep });
      y -= t.size * 1.08;
    }
    const top = W - M - titleH - 18;
    const b: Box = { x: M, y: M + 34, w: W - 2 * M, h: top - (M + 34) };
    page.drawRectangle({ x: b.x + 6, y: b.y - 6, width: b.w, height: b.h, color: deep, opacity: 0.18 });
    page.drawRectangle({ x: b.x - 6, y: b.y - 6, width: b.w + 12, height: b.h + 12, color: WHITE });
    clipped(page, "rect", b, () => art(b));
    spaced(page, byline, W / 2, M + 6, 10, fonts.textBold, deep, 2);
    return;
  }

  if (style === "arche") {
    // Fond de couleur profonde, illustration dans une arche, titre crème en haut.
    page.drawRectangle({ x: 0, y: 0, width: W, height: W, color: deep });
    for (let i = 0; i < 18; i++) star(page, 24 + ((i * 167) % (W - 48)), W * 0.62 + ((i * 89) % (W * 0.36)), 2 + (i % 3), rgb(1, 0.85, 0.5), 0.5);
    const t = fitTitle(story.title, fonts.title, 40, 24, W - 2 * M, 2);
    let y = W - M - t.size * 0.7;
    for (const line of t.lines) {
      page.drawText(line, { x: W / 2 - fonts.title.widthOfTextAtSize(line, t.size) / 2, y, size: t.size, font: fonts.title, color: rgb(1, 0.95, 0.86) });
      y -= t.size * 1.08;
    }
    const aw = W * 0.64;
    const top = y - 6;
    const b: Box = { x: (W - aw) / 2, y: M + 22, w: aw, h: top - (M + 22) };
    clipped(page, "arch", { x: b.x - 7, y: b.y - 7, w: b.w + 14, h: b.h + 14 }, () =>
      page.drawRectangle({ x: 0, y: 0, width: W, height: W, color: rgb(1, 0.85, 0.5) }),
    );
    clipped(page, "arch", b, () => art(b));
    spaced(page, byline, W / 2, M - 6, 10, fonts.textBold, rgb(1, 0.95, 0.86), 2);
    return;
  }

  // medaillon : papier clair, grand cercle illustré, titre dessous.
  page.drawRectangle({ x: 0, y: 0, width: W, height: W, color: light });
  const d = W * 0.6;
  const c: Box = { x: (W - d) / 2, y: W - M - d + 8, w: d, h: d };
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    page.drawCircle({ x: W / 2 + Math.cos(a) * (d / 2 + 16), y: c.y + d / 2 + Math.sin(a) * (d / 2 + 16), size: i % 3 ? 1.6 : 3, color: deep, opacity: 0.55 });
  }
  clipped(page, "circle", c, () => art(c));
  const t = fitTitle(story.title, fonts.title, 38, 22, W - 2 * M, 2);
  let y = c.y - 24 - t.size * 0.8;
  for (const line of t.lines) {
    page.drawText(line, { x: W / 2 - fonts.title.widthOfTextAtSize(line, t.size) / 2, y, size: t.size, font: fonts.title, color: deep });
    y -= t.size * 1.08;
  }
  spaced(page, byline, W / 2, Math.max(M - 8, y + t.size * 0.2), 10, fonts.textBold, ROSE, 2);
}

export type BookImages = { cover?: Buffer; pages: (Buffer | undefined)[]; spots?: (Buffer | undefined)[] };

async function embed(doc: PDFDocument, buf: Buffer): Promise<PDFImage> {
  const isPng = buf[0] === 0x89 && buf[1] === 0x50;
  return isPng ? doc.embedPng(buf) : doc.embedJpg(buf);
}

export async function buildBookPdf(spec: BookSpec, story: Story, images: BookImages): Promise<Buffer> {
  const doc = await PDFDocument.create();
  doc.setTitle(story.title);
  doc.setAuthor("Qidram");
  doc.setCreator("Qidram");
  doc.setLanguage("fr-FR");
  const fonts = await loadFonts(doc);

  /* 1. Couverture */
  await coverPage(doc, doc.addPage([W, W]), spec, story, images.cover, fonts);

  /* 2. Page de garde */
  {
    const page = doc.addPage([W, W]);
    page.drawRectangle({ x: 0, y: 0, width: W, height: W, color: WHITE });
    for (let i = 0; i < 14; i++) star(page, 30 + ((i * 167) % (W - 60)), 30 + ((i * 113) % (W - 60)), 5 + (i % 3) * 2, ROSE, 0.12);
    centeredBlock(page, "Ce livre appartient à", { font: fonts.text, size: 18, min: 14, width: W - 2 * M, height: 40, cx: W / 2, cy: W * 0.74, color: MUTED });
    centeredBlock(page, spec.child, { font: fonts.title, size: 64, min: 30, width: W - 2 * M, height: 100, cx: W / 2, cy: W * 0.6, color: ROSE, leading: 1.05 });
    star(page, W / 2, W * 0.45, 10, rgb(1, 0.78, 0.25));
  }

  /* 3. Les 10 doubles pages */
  const size = textSize(spec.age);
  for (let i = 0; i < story.pages.length; i++) {
    const p = story.pages[i];
    // Une double page sur trois : l'image passe à gauche et le texte à droite.
    const imageFirst = i % 3 === 1;
    const textPage = async (pg: PDFPage) => {
      pg.drawRectangle({ x: 0, y: 0, width: W, height: W, color: PAPER });
      const spotBuf = images.spots?.[i];
      if (spotBuf) {
        const kind = LAYOUTS[i % LAYOUTS.length];
        const lay = layoutFor(kind);
        drawFit(pg, await embed(doc, spotBuf), lay.spot);
        storyText(pg, p.text, fonts, size, ROSE, lay.text);
      } else storyText(pg, p.text, fonts, size, ROSE);
    };
    const imagePage = async (pg: PDFPage) => {
      const img = images.pages[i];
      if (img) pg.drawImage(await embed(doc, img), { x: 0, y: 0, width: W, height: W });
      else demoArt(pg, spec, i + 1, fonts);
    };
    const first = doc.addPage([W, W]);
    const second = doc.addPage([W, W]);
    await (imageFirst ? imagePage(first) : textPage(first));
    await (imageFirst ? textPage(second) : imagePage(second));
    const tp = imageFirst ? second : first;
    const num = String(3 + i * 2 + (imageFirst ? 1 : 0));
    tp.drawText(num, { x: W / 2 - fonts.text.widthOfTextAtSize(num, 11) / 2, y: 22, size: 11, font: fonts.text, color: MUTED });
  }

  /* 4. Fin */
  {
    const page = doc.addPage([W, W]);
    page.drawRectangle({ x: 0, y: 0, width: W, height: W, color: rgb(1, 0.94, 0.96) });
    for (let i = 0; i < 18; i++) star(page, 30 + ((i * 151) % (W - 60)), 30 + ((i * 97) % (W - 60)), 5 + (i % 4) * 2, ROSE, 0.18);
    centeredBlock(page, "Fin", { font: fonts.title, size: 78, min: 40, width: W - 2 * M, height: 100, cx: W / 2, cy: W * 0.8, color: ROSE, leading: 1 });
    centeredBlock(page, story.end, { font: fonts.text, size: 18, min: 13, width: W - 2 * M - 40, height: 70, cx: W / 2, cy: W * 0.65, color: INK });
    // le mot du parent, qui restera pour toujours
    if (spec.dedication) {
      roundRect(page, M, W * 0.14, W - 2 * M, W * 0.38, 24, WHITE, 0.92);
      centeredBlock(page, spec.dedication, { font: fonts.text, size: 19, min: 12, width: W - 2 * M - 60, height: W * 0.26, cx: W / 2, cy: W * 0.35, color: INK, leading: 1.5 });
      centeredBlock(page, spec.from ? `— ${spec.from}` : "", { font: fonts.textBold, size: 15, min: 11, width: W - 2 * M - 40, height: 26, cx: W / 2, cy: W * 0.19, color: MUTED });
    }
  }

  /* 5. Quatrième de couverture */
  {
    const page = doc.addPage([W, W]);
    page.drawRectangle({ x: 0, y: 0, width: W, height: W, color: ROSE });
    for (let i = 0; i < 12; i++) star(page, 40 + ((i * 173) % (W - 80)), 40 + ((i * 89) % (W - 80)), 6 + (i % 3) * 3, WHITE, 0.25);
    centeredBlock(page, "Qidram", { font: fonts.title, size: 54, min: 30, width: W - 2 * M, height: 70, cx: W / 2, cy: W * 0.55, color: WHITE, leading: 1 });
    const date = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Kinshasa" }).format(new Date());
    centeredBlock(page, `Un livre imaginé pour ${spec.child}, le ${date}.`, { font: fonts.text, size: 17, min: 12, width: W - 2 * M, height: 60, cx: W / 2, cy: W * 0.42, color: WHITE });
  }

  return Buffer.from(await doc.save());
}

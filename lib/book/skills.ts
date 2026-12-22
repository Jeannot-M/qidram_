import "server-only";
import { promises as fs } from "fs";
import path from "path";

/** Les règles que l'agent suit pour fabriquer un livre. Modifiables dans lib/book/skills/*.md. */
export const SKILLS = [
  { id: "format", title: "Le format d’un album", file: "format.md" },
  { id: "histoire", title: "Écrire l’histoire", file: "histoire.md" },
  { id: "illustration", title: "Illustrer le livre", file: "illustration.md" },
  { id: "securite", title: "Sécurité et respect", file: "securite.md" },
] as const;

export type SkillId = (typeof SKILLS)[number]["id"];

const cache = new Map<string, string>();

export async function readSkill(id: SkillId): Promise<string> {
  const hit = cache.get(id);
  if (hit) return hit;
  const file = SKILLS.find((s) => s.id === id)!.file;
  const text = await fs.readFile(path.join(process.cwd(), "lib", "book", "skills", file), "utf8");
  cache.set(id, text);
  return text;
}

/** Le paragraphe de style des illustrations (première section du skill 3). */
export async function illustrationStyle(): Promise<string> {
  const text = await readSkill("illustration");
  const m = text.match(/## Le style[^\n]*\n([\s\S]*?)\n## /);
  return (m?.[1] ?? "").trim();
}

import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { runEngineAction, saveKeysAction, saveSalesAction, testKeysAction } from "../actions";
import StudioShell from "@/components/book/StudioShell";
import type { StudioNode } from "@/components/book/StudioGraph";
import { NODES } from "@/lib/book/engine";
import { IMAGE_MODELS, PRICE_MAX, PRICE_MIN, getSales, keysOverview } from "@/lib/book/keys";
import { WRITER_MODELS } from "@/lib/book/writer";
import { readSkill, SKILLS, type SkillId } from "@/lib/book/skills";
import type { Stage } from "@/lib/book/types";
import { isAdmin } from "@/lib/admin-auth";
import { canShareFiles, listOrders } from "@/lib/store";
import { isWorking, liveBook } from "./data";

export const metadata: Metadata = { title: "Studio des livres · Qidram", robots: { index: false, follow: false } };

const NODE_SKILLS: Partial<Record<Stage, SkillId[]>> = {
  guard: ["securite"],
  story: ["histoire", "format", "securite"],
  hero: ["illustration"],
  pictures: ["illustration"],
  layout: ["format"],
};

export default async function StudioPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await isAdmin())) redirect("/admin");
  const sp = await searchParams;
  const test = (k: string) => {
    const v = typeof sp[k] === "string" ? (sp[k] as string) : undefined;
    return v ? { ok: v[0] === "1", text: v.slice(1) } : undefined;
  };

  const books = (await listOrders()).filter((o) => o.kind === "book" && o.job).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const active = books.filter(isWorking);
  const keys = await keysOverview();
  const sales = await getSales();
  const painterOk = keys.kie.set && canShareFiles;

  const status = (id: Stage): Pick<StudioNode, "status" | "statusText" | "engine"> => {
    if (id === "story")
      return keys.kie.set && keys.writer.startsWith("claude")
        ? { status: "ok", statusText: "Claude branché", engine: `Claude (${keys.writer}) via Kie.ai${keys.deepseek.set ? " · DeepSeek en secours" : ""}` }
        : keys.deepseek.set
          ? { status: "ok", statusText: "DeepSeek branché", engine: `DeepSeek (${keys.deepseek.model})${keys.kie.set ? " · Claude en secours" : ""}` }
          : { status: "demo", statusText: "Clé manquante : exemple", engine: "Histoire d’exemple" };
    if (id === "hero" || id === "pictures")
      return painterOk
        ? { status: "ok", statusText: "Kie.ai branché", engine: `Kie.ai · ${keys.kie.model}` }
        : { status: "demo", statusText: keys.kie.set ? "Stockage local : exemple" : "Clé Kie manquante", engine: "Illustrations d’exemple" };
    if (id === "layout") return { status: "ok", statusText: "Album 21 × 21 cm", engine: "PDF intégré (pdf-lib), polices Alegreya et Fraunces" };
    if (id === "done") return { status: "ok", statusText: "Page de suivi" };
    if (id === "guard") return { status: "ok", statusText: "Actif" };
    return { status: "ok", statusText: "Automatique" };
  };

  const nodes: StudioNode[] = await Promise.all(
    NODES.map(async (n) => ({
      ...n,
      ...status(n.id),
      count: n.id === "done" ? books.filter((b) => b.job!.stage === "done").length : books.filter((b) => b.job!.stage === n.id).length,
      skills: await Promise.all(
        (NODE_SKILLS[n.id] ?? []).map(async (s) => ({ title: SKILLS.find((k) => k.id === s)!.title, body: await readSkill(s) })),
      ),
    })),
  );

  const shown = active[0] ?? books[0];

  return (
    <StudioShell
      nodes={nodes}
      running={active.length > 0}
      live={shown ? liveBook(shown) : null}
      booksCount={books.length}
      toDeliver={active.length}
      keys={keys}
      models={IMAGE_MODELS.map((m) => ({ id: m.id, label: m.label }))}
      writerModels={WRITER_MODELS.map((m) => ({ id: m.id, label: m.label }))}
      tests={{ ds: test("ds"), cl: test("cl"), kie: test("kie"), saved: sp.cles === "ok" }}
      canShareFiles={canShareFiles}
      sales={{ ...sales, min: PRICE_MIN, max: PRICE_MAX, saved: sp.vente === "ok", badPrice: sp.vente === "prix" }}
      saveSales={saveSalesAction}
      saveKeys={saveKeysAction}
      testKeys={testKeysAction}
      runEngine={runEngineAction}
    />
  );
}

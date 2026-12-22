"use client";

import "@xyflow/react/dist/style.css";
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

export type StudioNode = {
  id: string;
  title: string;
  text: string;
  count: number;
  status: "ok" | "demo" | "idle";
  statusText: string;
  engine?: string;
  skills: { title: string; body: string }[];
};

type Data = {
  title: string;
  statusText: string;
  status: "ok" | "demo" | "idle" | "source";
  count: number;
  icon: string;
  vertical: boolean;
  reverse?: boolean;
  selected: boolean;
  below?: boolean;
};

const ICONS: Record<string, string> = {
  form: "M7 4h10v16H7z M10 8h4M10 12h4M10 16h2",
  photo: "M12 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z M5 20c.9-3.3 3.6-5.5 7-5.5s6.1 2.2 7 5.5",
  rules: "M6 4h9l3 3v13H6z M9 10h6M9 14h6M9 18h4",
  style: "M4 20l4-1 10-10-3-3L5 16z M14 6l3 3",
  queued: "M3 7h18v10H3z M3 11h18 M7 15h3",
  guard: "M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6z M9 12l2 2 4-4",
  story: "M4 19.5V5a2 2 0 0 1 2-2h12v15H6a2 2 0 0 0-2 2z M8 7h7M8 11h5",
  hero: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M5 21c.8-3.5 3.6-6 7-6s6.2 2.5 7 6",
  pictures: "M4 5h16v14H4z M4 16l5-5 4 4 3-3 4 4 M15.5 9.5h.01",
  layout: "M3 6c3-1 6-1 9 1 3-2 6-2 9-1v13c-3-1-6-1-9 1-3-2-6-2-9-1z M12 7v13",
  done: "M12 4v11m0 0-4.2-4.2M12 15l4.2-4.2M5 19h14",
};

function EngineNode({ data }: NodeProps<Node<Data>>) {
  const v = data.vertical;
  return (
    <div className="fnode" data-status={data.status} data-selected={data.selected}>
      <Handle type="target" position={v ? Position.Top : data.reverse ? Position.Right : Position.Left} className="fnode__port" />
      <span className="fnode__icon" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
          <path d={ICONS[data.icon]} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="fnode__text">
        <b>{data.title}</b>
        <small>{data.statusText}</small>
      </span>
      {data.count > 0 && <span className="fnode__count">{data.count}</span>}
      <Handle type="source" position={v ? Position.Bottom : data.reverse ? Position.Left : Position.Right} className="fnode__port" />
      <Handle id="down" type="source" position={Position.Bottom} className="fnode__port fnode__port--side" />
      <Handle id="a" type="target" position={v ? Position.Left : Position.Top} className="fnode__port fnode__port--side" />
      <Handle id="b" type="target" position={v ? Position.Right : Position.Bottom} className="fnode__port fnode__port--side" />
    </div>
  );
}

function SourceNode({ data }: NodeProps<Node<Data>>) {
  return (
    <div className="fnode fnode--source" data-selected={data.selected}>
      <span className="fnode__icon" aria-hidden="true">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
          <path d={ICONS[data.icon]} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="fnode__text">
        <b>{data.title}</b>
        <small>{data.statusText}</small>
      </span>
      <Handle type="source" position={data.vertical ? Position.Right : data.below ? Position.Top : Position.Bottom} className="fnode__port" />
    </div>
  );
}

const nodeTypes = { engine: EngineNode, source: SourceNode };

export const SOURCES = [
  { id: "src-form", icon: "form", title: "Formulaire du parent", statusText: "Prénom, âge, monde", to: "queued", text: "Les réponses du parent : prénom, fille ou garçon, âge, ce qu’il ou elle adore, le monde choisi et la dédicace." },
  { id: "src-rules", icon: "rules", title: "Règles d’écriture", statusText: "3 skills", to: "story", text: "Les règles que l’écrivain suit : structure en 10 moments, longueur selon l’âge, ton, sécurité." },
  { id: "src-photo", icon: "photo", title: "Photo de l’enfant", statusText: "Supprimée à la fin", to: "hero", text: "La photo envoyée par le parent. Elle sert à dessiner le personnage, puis elle est supprimée." },
  { id: "src-style", icon: "style", title: "Style d’illustration", statusText: "1 skill", to: "pictures", text: "Le style des images : même visage sur toutes les pages, couleur de peau respectée, aucun texte dans l’image." },
];

export default function StudioGraph({
  nodes,
  running,
  open,
  onOpen,
}: {
  nodes: StudioNode[];
  running: boolean;
  open: string;
  onOpen: (id: string) => void;
}) {
  const router = useRouter();
  const [vertical, setVertical] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 700px)");
    const set = () => setVertical(mq.matches);
    set();
    mq.addEventListener("change", set);
    return () => mq.removeEventListener("change", set);
  }, []);

  // Le canvas se met à jour tout seul pendant qu'un livre se fabrique.
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(t);
  }, [running, router]);

  const { flowNodes, flowEdges } = useMemo(() => {
    // Sur grand écran, le moteur fait un « serpent » sur deux rangées : les nœuds restent lisibles.
    const gap = vertical ? 110 : 230;
    const ROW2 = 270;
    const FIRST_ROW = 4;
    const pos = (i: number) =>
      vertical ? { x: 0, y: i * gap } : i < FIRST_ROW ? { x: i * gap, y: 0 } : { x: (FIRST_ROW - 1 - (i - FIRST_ROW)) * gap, y: ROW2 };
    const flowNodes: Node<Data>[] = nodes.map((n, i) => ({
      id: n.id,
      type: "engine",
      position: pos(i),
      data: { title: n.title, statusText: n.statusText, status: n.status, count: n.count, icon: n.id, vertical, reverse: !vertical && i >= FIRST_ROW, selected: open === n.id },
    }));
    const idx = (id: string) => nodes.findIndex((n) => n.id === id);
    SOURCES.forEach((s, k) => {
      const i = idx(s.to);
      const p = pos(i);
      flowNodes.push({
        id: s.id,
        type: "source",
        position: vertical ? { x: -250, y: i * gap - 10 } : { x: p.x + 5, y: k % 2 === 0 ? p.y - 130 : p.y + 125 },
        data: { title: s.title, statusText: s.statusText, status: "source", count: 0, icon: s.icon, vertical, selected: open === s.id, below: !vertical && k % 2 === 1 },
      });
    });
    const turn = (i: number) => !vertical && i === FIRST_ROW - 1; // passage de la 1re à la 2e rangée
    const flowEdges: Edge[] = nodes.slice(1).map((n, i) => ({
      id: `e-${nodes[i].id}-${n.id}`,
      source: nodes[i].id,
      target: n.id,
      ...(turn(i) ? { sourceHandle: "down", targetHandle: "a" } : {}),
      animated: running,
      className: "fedge",
    }));
    const side = (k: number) => (vertical || k % 2 === 0 ? "a" : "b");
    SOURCES.forEach((s, k) =>
      flowEdges.push({ id: `e-${s.id}`, source: s.id, target: s.to, targetHandle: side(k), className: "fedge fedge--source" }),
    );
    // le style sert aussi au personnage
    if (vertical) flowEdges.push({ id: "e-style-hero", source: "src-style", target: "hero", targetHandle: side(3), className: "fedge fedge--source" });
    return { flowNodes, flowEdges };
  }, [nodes, vertical, open, running]);

  return (
    <div className="canvas" data-running={running}>
      <div className="canvas__board">
        <ReactFlow
          key={vertical ? "v" : "h"}
          nodes={flowNodes}
          edges={flowEdges}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.08 }}
          nodesDraggable
          nodesConnectable={false}
          elementsSelectable
          onNodeClick={(_, n) => onOpen(n.id)}
          proOptions={{ hideAttribution: true }}
          minZoom={0.3}
          maxZoom={1.6}
        >
          <Background variant={BackgroundVariant.Dots} gap={18} size={1.2} color="#d9cdd0" />
          <Controls showInteractive={false} position="bottom-left" />
        </ReactFlow>
        <p className="canvas__live">
          <span aria-hidden="true" />
          {running ? "Le moteur travaille" : "En attente d’un paiement"}
        </p>
      </div>

    </div>
  );
}

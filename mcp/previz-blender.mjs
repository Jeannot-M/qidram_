/**
 * Previz Qidram : transforme le plan de previz d'une scène en un script Blender (bpy),
 * puis le rend sans ouvrir Blender (blender -b). Les blocs suivent la skill « previz » :
 * personnes en deux blocs codés (devant rouge, côtés verts, dos noir), décor en boîtes grises,
 * objets en une forme de couleur vive, rendu Workbench plat en MP4 24 i/s.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CAPS, HEIGHTS, withMotion } from "../lib/wedding/previz-motion.mjs";

export { CAPS, withMotion };

const here = dirname(fileURLToPath(import.meta.url));
const HELPERS = readFileSync(join(here, "blockout.py"), "utf8");

/** Taille du rendu selon le format du film. */
const RES = { "16:9": [1280, 720], "9:16": [720, 1280], "1:1": [960, 960] };

const BUILD = String.raw`
import json, math, os
PLAN = json.loads(PLAN_JSON)
seconds = PLAN["seconds"]
setup_scene(seconds=seconds, fps=24, res=tuple(PLAN["res"]))
p = PLAN["previz"]
for i, s in enumerate(p.get("set", [])):
    w, d, h = s["size"]
    o = box("SET_%02d_%s" % (i + 1, s["name"].replace(" ", "_")), (w, d, h), (s["at"][0], s["at"][1], s.get("z") or 0), "grey")
    o.rotation_euler = (0, 0, math.radians(s.get("rot", 0) or 0))
SQUASH = {"stand": 1.0, "sit": 0.62, "crouch": 0.55, "lie": 0.28}
actors = {}
for c in p.get("cast", []):
    who = c["who"]
    root = make_character(PLAN["names"][who], height=PLAN["heights"][who], cap=PLAN["caps"][who],
                          location=(c["at"][0], c["at"][1], 0), facing_deg=c["facing"])
    actors[who] = root
    # Un bandeau de couleur sur la tête : il se voit aussi à hauteur des yeux, pour distinguer les deux personnes.
    for ch in bpy.data.objects[root["previz_body"]].children:
        if ch.name.endswith("_head"):
            hs = ch.dimensions
            box(ch.name + "_cap", (hs.x * 1.04, hs.y * 1.04, hs.z * 0.32), (0, 0, hs.z * 0.78), PLAN["caps"][who], parent=ch)
    key(root, 0, loc=(c["at"][0], c["at"][1], 0), rot_deg=(0, 0, c["facing"]))
    pose(root, 0, squash=SQUASH.get(c.get("pose") or "stand", 1.0))
    last = {"at": c["at"], "facing": c["facing"], "pose": c.get("pose") or "stand", "t": 0}
    for mv in sorted(c.get("moves") or [], key=lambda m: m["t"]):
        t = min(max(mv["t"], 0), seconds)
        if mv.get("at") is not None:
            dx, dy = mv["at"][0] - last["at"][0], mv["at"][1] - last["at"][1]
            dist = math.hypot(dx, dy)
            # Une vraie marche (plus de 0,8 m à plus de 0,5 m/s) : la personne se tourne d'abord vers où elle va.
            if mv.get("facing") is None and dist > 0.8 and dist / max(t - last["t"], 0.1) > 0.5:
                turn = math.degrees(math.atan2(dx, -dy))
                start = min(last["t"] + 0.4, t)
                root.rotation_euler = (0, 0, math.radians(turn))
                root.keyframe_insert("rotation_euler", frame=sec(start))
                last["facing"] = turn
            last["at"] = mv["at"]
        if mv.get("facing") is not None:
            last["facing"] = mv["facing"]
        last["t"] = t
        if mv.get("pose"):
            last["pose"] = mv["pose"]
        key(root, t, loc=(last["at"][0], last["at"][1], 0), rot_deg=(0, 0, last["facing"]))
        pose(root, t, squash=SQUASH.get(last["pose"], 1.0))
ALIAS = {"silver": "white", "gold": "yellow", "golden": "yellow", "brown": "tan", "beige": "tan", "pink": "magenta",
         "rose": "magenta", "violet": "purple", "cyan": "teal", "gray": "lightgrey", "grey": "lightgrey"}
def prop_colour(c):
    c = (c or "").lower()
    c = ALIAS.get(c, c)
    return c if c in COLOURS and c not in ("red", "green", "black", "orange") else "magenta"
for i, pr in enumerate(p.get("props") or []):
    holder = actors.get(pr.get("holder"))
    name = "PROP_%s" % pr["name"].replace(" ", "_")
    if holder is not None:
        # Accroché au corps, à hauteur des mains : il suit la personne, debout comme assise.
        body = bpy.data.objects[holder["previz_body"]]
        bh = body.dimensions.z / max(body.scale.z, 0.01)
        make_prop(name, "box", tuple(pr["size"]), prop_colour(pr["colour"]), body, offset=(0.0, -(body.dimensions.y / 2 + pr["size"][1] / 2 + 0.02), bh * 0.55))
    else:
        at = pr.get("at") or [0, 0, 0.8]
        box(name, tuple(pr["size"]), tuple(at), prop_colour(pr["colour"]))
cam_p = p["camera"]
cam = add_camera("CAM_main", lens=cam_p["lens"], location=tuple(cam_p["at"]))
aim = empty("CAM_aim", tuple(cam_p["aim"]))
_aim_at(cam, aim)
key(cam, 0, loc=tuple(cam_p["at"]))
key(aim, 0, loc=tuple(cam_p["aim"]))
key_lens(cam, 0, cam_p["lens"])
keys = sorted(cam_p.get("keys") or [], key=lambda k: k["t"])
end = None if keys else cam_p.get("end")
prev = {"at": cam_p["at"], "aim": cam_p["aim"], "lens": cam_p["lens"]}
for k in keys:
    t = min(max(k["t"], 0), seconds)
    prev = {"at": k["at"], "aim": k.get("aim") or prev["aim"], "lens": k.get("lens") or prev["lens"]}
    key(cam, t, loc=tuple(prev["at"]))
    key(aim, t, loc=tuple(prev["aim"]))
    key_lens(cam, t, prev["lens"])
if end:
    key(cam, seconds, loc=tuple(end["at"]))
    key(aim, seconds, loc=tuple(end.get("aim") or cam_p["aim"]))
    key_lens(cam, seconds, end.get("lens") or cam_p["lens"])
# Courbes « auto clamped » simples, sans lissage d'accélération : le lecteur 3D du studio les calcule à l'identique.
for action in bpy.data.actions:
    curves = [fc for layer in getattr(action, "layers", []) for strip in layer.strips for bag in strip.channelbags for fc in bag.fcurves]
    for fc in curves or list(getattr(action, "fcurves", [])):
        fc.auto_smoothing = "NONE"
        fc.update()
out = PLAN["out"]
os.makedirs(os.path.dirname(out), exist_ok=True)
scene = bpy.context.scene
scene.render.filepath = out
scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=out.replace(".mp4", ".blend"))
if PLAN.get("render", True):
    for name, t in (("debut", 0), ("milieu", seconds / 2), ("fin", max(seconds - 1 / 24, 0))):
        render_still(out.replace(".mp4", "-%s.png" % name), seconds=t)
    render_mp4(out)
print("PREVIZ_OK", out)
`;

/** Le script Blender complet d'une scène. */
export function previzScript(film, n, outDir, render = true) {
  const sc = film.script?.scenes[n - 1];
  if (!sc) throw new Error(`Scène ${n} introuvable.`);
  if (!sc.previz) throw new Error(`La scène ${n} n'a pas encore de plan de previz : lance qidram_plan_previz.`);
  const slug = (s) => s.normalize("NFD").replace(/[^\w]/g, "").slice(0, 20) || "P";
  const seconds = Math.max(2, Math.round(sc.seconds));
  const { previz } = withMotion(sc.previz, sc.shot, seconds);
  const plan = {
    seconds,
    res: RES[film.format] ?? RES["16:9"],
    previz,
    names: { a: `PA_${slug(film.names.a)}`, b: `PB_${slug(film.names.b)}` },
    heights: HEIGHTS,
    caps: CAPS,
    render,
    out: join(outDir, `scene-${String(n).padStart(2, "0")}.mp4`).replace(/\\/g, "/"),
  };
  return `${HELPERS}\n\nPLAN_JSON = r'''${JSON.stringify(plan)}'''\n${BUILD}`;
}

/** Où se trouve Blender sur cette machine. */
export function blenderPath(conf) {
  const candidates = [
    process.env.BLENDER_PATH,
    conf.BLENDER_PATH,
    "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe",
    "C:/Program Files/Blender Foundation/Blender 5.1/blender.exe",
    "C:/Program Files/Blender Foundation/Blender 5.0/blender.exe",
    "/Applications/Blender.app/Contents/MacOS/Blender",
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p)) ?? "blender";
}

/** Écrit le script et le rend avec Blender sans fenêtre. Renvoie les chemins du MP4, des images et du .blend. */
export async function renderPreviz(film, n, outDir, blender, { render = true } = {}) {
  mkdirSync(outDir, { recursive: true });
  const script = previzScript(film, n, outDir, render);
  const base = join(outDir, `scene-${String(n).padStart(2, "0")}`);
  writeFileSync(`${base}.py`, script);
  const log = await new Promise((resolve, reject) => {
    const p = spawn(blender, ["-b", "--factory-startup", "-P", `${base}.py`], { windowsHide: true });
    let out = "";
    const timer = setTimeout(() => {
      p.kill();
      reject(new Error("Blender a mis plus de 10 minutes : rendu arrêté."));
    }, 600_000);
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    p.on("error", (e) => {
      clearTimeout(timer);
      reject(new Error(`Blender introuvable (${e.message}). Mets BLENDER_PATH dans mcp/qidram.env.`));
    });
    p.on("close", () => {
      clearTimeout(timer);
      resolve(out);
    });
  });
  if (!log.includes("PREVIZ_OK")) throw new Error(`Le rendu Blender a échoué :\n${log.split(/\r?\n/).filter((l) => /error|Error|Traceback|line \d+/.test(l)).slice(-12).join("\n") || log.slice(-1500)}`);
  return {
    script: `${base}.py`,
    mp4: `${base}.mp4`,
    blend: `${base}.blend`,
    stills: ["debut", "milieu", "fin"].map((k) => `${base}-${k}.png`),
  };
}

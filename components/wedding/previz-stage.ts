// La maquette en blocs, dessinée avec Three.js. Elle reproduit mcp/previz-blender.mjs et mcp/blockout.py :
// mètres, sol à z = 0, Z vers le haut, une personne tournée vers -y quand son angle vaut 0.

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CAPS, HEIGHTS, RES, type Timeline, type Who } from "@/lib/wedding/previz-timeline";

/** Les couleurs de blockout.py (valeurs linéaires, comme dans Blender). */
const COLOURS: Record<string, [number, number, number]> = {
  red: [0.8, 0.05, 0.05],
  green: [0.1, 0.65, 0.2],
  black: [0.02, 0.02, 0.02],
  orange: [0.95, 0.55, 0.05],
  white: [0.92, 0.92, 0.92],
  yellow: [0.95, 0.8, 0.05],
  tan: [0.72, 0.58, 0.38],
  blue: [0.25, 0.4, 0.8],
  magenta: [0.9, 0.1, 0.7],
  grey: [0.45, 0.45, 0.45],
  darkgrey: [0.22, 0.22, 0.22],
  lightgrey: [0.7, 0.7, 0.7],
  purple: [0.5, 0.25, 0.75],
  teal: [0.1, 0.55, 0.55],
};

const ALIAS: Record<string, string> = { silver: "white", gold: "yellow", golden: "yellow", brown: "tan", beige: "tan", pink: "magenta", rose: "magenta", violet: "purple", cyan: "teal", gray: "lightgrey", grey: "lightgrey" };

function propColour(name: string) {
  const c = ALIAS[name.toLowerCase()] ?? name.toLowerCase();
  return c in COLOURS && !["red", "green", "black", "orange"].includes(c) ? c : "magenta";
}

export type View = "film" | "free";

/** Les points de vue rapides de la vue 3D. */
export type Angle = "all" | "top" | "front" | "side";

export type Stage = {
  canvas: HTMLCanvasElement;
  render: (seconds: number) => void;
  setView: (view: View) => void;
  look: (angle: Angle) => void;
  /** La place disponible à l'écran : la vue 3D la remplit, la caméra du film garde son format. */
  fit: (width: number, height: number) => void;
  dispose: () => void;
};

/** Tout ce qui aide à se repérer vit sur ce calque : la caméra du film ne le voit jamais. */
const GUIDES = 1;
const RED = 0xc2185b;

/** Une étiquette blanche avec un prénom, toujours lisible et toujours à la même taille. */
function label(text: string) {
  const canvas = document.createElement("canvas");
  const g = canvas.getContext("2d")!;
  const font = "600 44px system-ui, sans-serif";
  g.font = font;
  const name = text.length > 18 ? `${text.slice(0, 17)}…` : text;
  canvas.width = Math.ceil(g.measureText(name).width) + 48;
  canvas.height = 72;
  g.font = font;
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.roundRect(0, 0, canvas.width, canvas.height, 20);
  g.fill();
  g.fillStyle = "#241a1e";
  g.textBaseline = "middle";
  g.fillText(name, 24, canvas.height / 2 + 2);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, sizeAttenuation: false, depthTest: false }));
  sprite.scale.set((0.034 * canvas.width) / canvas.height, 0.034, 1);
  sprite.renderOrder = 10;
  return sprite;
}

/** Un trajet dessiné dans l'espace ; rien si l'on ne bouge presque pas. */
function trail(points: THREE.Vector3[], colour: number, radius: number) {
  const path = points.filter((p, i) => i === 0 || p.distanceTo(points[i - 1]) > 0.004);
  const length = path.reduce((sum, p, i) => sum + (i ? p.distanceTo(path[i - 1]) : 0), 0);
  if (path.length < 3 || length < 0.15) return null;
  return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), 80, radius, 6), new THREE.MeshBasicMaterial({ color: colour }));
}

function makeRenderer(width: number, height: number) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  return renderer;
}

function release(renderer: THREE.WebGLRenderer) {
  renderer.dispose();
  renderer.forceContextLoss();
  renderer.domElement.remove();
}

/** `shared` : un moteur prêté (miniatures), qui n'est pas libéré avec la maquette. */
export function createStage(timeline: Timeline, format: string, names: Record<Who, string>, shared?: THREE.WebGLRenderer): Stage {
  const [width, height] = RES[format] ?? RES["16:9"];
  const renderer = shared ?? makeRenderer(width, height);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("rgb(179, 179, 179)");

  const materials = new Map<string, THREE.MeshLambertMaterial>();
  const material = (name: string) => {
    let m = materials.get(name);
    if (!m) {
      const [r, g, b] = COLOURS[name] ?? COLOURS.grey;
      m = new THREE.MeshLambertMaterial({ color: new THREE.Color().setRGB(r, g, b) });
      materials.set(name, m);
    }
    return m;
  };

  /** Une boîte posée sur son origine (centre de la base), comme box() dans Blender. */
  const box = (size: readonly number[], colour: string | { front: string; back: string; side: string; top: string; bottom: string }, parent: THREE.Object3D = scene) => {
    const [x, y, z] = size.map((v) => Math.max(Math.abs(v), 0.001));
    const geometry = new THREE.BoxGeometry(x, y, z);
    geometry.translate(0, 0, z / 2);
    // Ordre des faces de Three.js : +x, -x, +y (dos), -y (devant), +z, -z.
    const mat = typeof colour === "string" ? material(colour) : [colour.side, colour.side, colour.back, colour.front, colour.top, colour.bottom].map(material);
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const ground = box([200, 200, 0.1], "darkgrey");
  ground.position.z = -0.1;
  ground.castShadow = false;

  for (const s of timeline.previz.set) {
    const mesh = box(s.size, "grey");
    mesh.position.set(s.at[0], s.at[1], s.z || 0);
    mesh.rotation.z = THREE.MathUtils.degToRad(s.rot ?? 0);
  }

  const people = new Map<Who, { root: THREE.Group; body: THREE.Mesh; size: [number, number, number] }>();
  for (const { who } of timeline.actors) {
    const k = HEIGHTS[who] / 1.71;
    const size: [number, number, number] = [0.45 * k, 0.28 * k, 1.45 * k];
    const headSize: [number, number, number] = [0.22 * k, 0.24 * k, 0.26 * k];
    const cap = CAPS[who];
    const root = new THREE.Group();
    scene.add(root);
    const body = box(size, { front: "red", side: "green", back: "black", top: "green", bottom: "black" }, root);
    const head = box(headSize, { front: "green", side: "red", back: "black", top: cap, bottom: "black" }, body);
    head.position.z = size[2];
    const band = box([headSize[0] * 1.04, headSize[1] * 1.04, headSize[2] * 0.32], cap, head);
    band.position.z = headSize[2] * 0.78;
    people.set(who, { root, body, size });
  }

  for (const prop of timeline.previz.props ?? []) {
    const holder = prop.holder ? people.get(prop.holder) : undefined;
    const mesh = box(prop.size, propColour(prop.colour), holder?.body ?? scene);
    if (holder) mesh.position.set(0, -(holder.size[1] / 2 + prop.size[1] / 2 + 0.02), holder.size[2] * 0.55);
    else mesh.position.set(...(prop.at ?? [0, 0, 0.8]));
  }

  const filmCamera = new THREE.PerspectiveCamera(40, width / height, 0.1, 2000);
  filmCamera.up.set(0, 0, 1);
  const freeCamera = new THREE.PerspectiveCamera(45, width / height, 0.1, 2000);
  freeCamera.up.set(0, 0, 1);

  // L'éclairage « studio » de Blender suit la caméra ; seules les ombres sont fixes dans le décor.
  const ambient = new THREE.AmbientLight(0xffffff, 0.035 * Math.PI);
  scene.add(ambient);
  const key = new THREE.DirectionalLight(0xffffff, 0.3 * Math.PI);
  const fill = new THREE.DirectionalLight(0xffffff, 0.09 * Math.PI);
  const rig = new THREE.Group();
  scene.add(rig);
  key.position.set(-0.7, 0.2, 0.68);
  fill.position.set(0.6, 0, 0.8);
  rig.add(key, fill, key.target, fill.target);
  const sun = new THREE.DirectionalLight(0xffffff, 0.09 * Math.PI);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 0.5, far: 80 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  const centre = new THREE.Vector3(...timeline.camera(0).aim);
  sun.position.set(centre.x + 12, centre.y - 12, 17);
  sun.target.position.set(centre.x, centre.y, 0);
  scene.add(sun, sun.target);

  // La vue 3D : sol quadrillé au mètre, caméra du film, trajets et prénoms.
  const marker = new THREE.PerspectiveCamera(40, width / height, 0.15, 1.2);
  marker.up.set(0, 0, 1);
  const helper = new THREE.CameraHelper(marker);
  const red = new THREE.Color(RED);
  helper.setColors(red, red, red, red, red);
  const tags = new Map<Who, THREE.Sprite>();
  const samples = Array.from({ length: 61 }, (_, i) => (i / 60) * timeline.seconds);
  if (!shared) {
    const guides = new THREE.Group();
    const grid = new THREE.GridHelper(60, 60, 0x8a8386, 0x5c5759);
    grid.rotation.x = Math.PI / 2;
    grid.position.z = 0.01;
    guides.add(grid, helper);
    const cameraTrail = trail(samples.map((t) => new THREE.Vector3(...timeline.camera(t).at)), RED, 0.025);
    if (cameraTrail) guides.add(cameraTrail);
    for (const actor of timeline.actors) {
      const walk = trail(samples.map((t) => { const p = actor.at(t); return new THREE.Vector3(p.x, p.y, 0.04); }), actor.who === "a" ? 0xf2a02c : 0x2fb3b3, 0.03);
      if (walk) guides.add(walk);
      const tag = label(names[actor.who]);
      tags.set(actor.who, tag);
      guides.add(tag);
    }
    guides.traverse((o) => o.layers.set(GUIDES));
    scene.add(guides);
    freeCamera.layers.enable(GUIDES);
  }

  // Ce que la vue d'ensemble doit contenir : les personnes et la caméra, du début à la fin.
  const action = new THREE.Box3();
  for (const t of samples) {
    action.expandByPoint(new THREE.Vector3(...timeline.camera(t).at));
    for (const actor of timeline.actors) {
      const p = actor.at(t);
      action.expandByPoint(new THREE.Vector3(p.x, p.y, 0)).expandByPoint(new THREE.Vector3(p.x, p.y, 1.8));
    }
  }
  if (!timeline.actors.length) action.expandByPoint(centre);
  const sphere = action.getBoundingSphere(new THREE.Sphere());

  const controls = new OrbitControls(freeCamera, renderer.domElement);
  controls.enabled = false;
  controls.minDistance = 1;
  controls.maxDistance = 60;
  controls.maxPolarAngle = Math.PI / 2 - 0.02;
  renderer.domElement.style.touchAction = "auto";
  let view: View = "film";
  let now = 0;
  let placed = false;
  const room = { width, height };

  const resize = () => {
    if (shared) return;
    if (view === "film") {
      renderer.setPixelRatio(1);
      renderer.setSize(width, height, false);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(room.width, room.height, false);
    freeCamera.aspect = room.width / room.height;
    freeCamera.updateProjectionMatrix();
  };

  /** L'image de la caméra du film, incrustée en haut à droite de la vue 3D. */
  const inset = () => {
    const ratio = width / height;
    const h = Math.min((room.width * 0.28) / ratio, room.height * 0.36, 260 / ratio);
    return { w: Math.round(h * ratio), h: Math.round(h) };
  };

  const look = (angle: Angle) => {
    const direction = new THREE.Vector3();
    if (angle === "top") direction.set(0, -0.001, 1);
    else if (angle === "front") direction.set(0, -1, 0.12);
    else if (angle === "side") direction.set(1, 0, 0.12);
    else {
      // Du côté de la caméra du film, là où le décor est ouvert, mais plus haut.
      const c = timeline.camera(0);
      direction.set(c.at[0] - c.aim[0], c.at[1] - c.aim[1], 0);
      if (direction.length() < 0.1) direction.set(0, -1, 0);
      direction.normalize().applyAxisAngle(new THREE.Vector3(0, 0, 1), 0.5).setZ(0.55);
    }
    const half = THREE.MathUtils.degToRad(freeCamera.fov / 2);
    const narrow = Math.min(half, Math.atan(Math.tan(half) * freeCamera.aspect));
    const distance = THREE.MathUtils.clamp((sphere.radius * 1.05) / Math.sin(narrow), 4, 55);
    controls.target.copy(sphere.center);
    // Un peu plus bas dans l’image, pour laisser la place à l’incrustation.
    if (angle === "all") controls.target.z += sphere.radius * 0.22;
    freeCamera.position.copy(controls.target).add(direction.setLength(distance));
    controls.update();
    placed = true;
  };

  const vfov = (lens: number) => THREE.MathUtils.radToDeg(2 * Math.atan((18 / lens) * (height / Math.max(width, height))));

  const render = (seconds: number) => {
    now = seconds;
    for (const actor of timeline.actors) {
      const person = people.get(actor.who)!;
      const s = actor.at(seconds);
      person.root.position.set(s.x, s.y, 0);
      person.root.rotation.z = THREE.MathUtils.degToRad(s.facing);
      person.body.scale.z = s.squash;
      tags.get(actor.who)?.position.set(s.x, s.y, HEIGHTS[actor.who] * s.squash + (actor.who === "a" ? 0.35 : 0.95));
    }
    const c = timeline.camera(seconds);
    for (const cam of [filmCamera, marker]) {
      cam.position.set(...c.at);
      cam.lookAt(...c.aim);
      cam.fov = vfov(c.lens);
      cam.updateProjectionMatrix();
    }
    marker.updateMatrixWorld();
    helper.update();
    if (view === "film") {
      rig.quaternion.copy(filmCamera.quaternion);
      renderer.render(scene, filmCamera);
      return;
    }
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, room.width, room.height);
    rig.quaternion.copy(freeCamera.quaternion);
    renderer.render(scene, freeCamera);
    // L'incrustation, dans un cadre blanc.
    const { w, h } = inset();
    const x = room.width - w - 12;
    const y = room.height - h - 12;
    renderer.setScissorTest(true);
    renderer.setScissor(x - 2, y - 2, w + 4, h + 4);
    renderer.setClearColor(0xffffff);
    renderer.clear();
    renderer.setScissor(x, y, w, h);
    renderer.setViewport(x, y, w, h);
    rig.quaternion.copy(filmCamera.quaternion);
    renderer.shadowMap.autoUpdate = false;
    renderer.render(scene, filmCamera);
    renderer.shadowMap.autoUpdate = true;
    renderer.setScissorTest(false);
  };

  /** Dit à l'écran où se trouve l'incrustation, pour y poser son bouton. */
  const announce = () => {
    const { w, h } = inset();
    const frame = renderer.domElement.parentElement?.parentElement;
    frame?.style.setProperty("--inset-w", `${w}px`);
    frame?.style.setProperty("--inset-h", `${h}px`);
  };

  controls.addEventListener("change", () => view === "free" && render(now));

  return {
    canvas: renderer.domElement,
    render,
    setView(next) {
      if (next === view) return;
      view = next;
      controls.enabled = next === "free";
      renderer.domElement.style.touchAction = next === "free" ? "none" : "auto";
      resize();
      if (next === "free") {
        announce();
        if (!placed) look("all");
      } else {
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, width, height);
      }
      render(now);
    },
    look(angle) {
      look(angle);
      render(now);
    },
    fit(w, h) {
      if (w < 2 || h < 2 || (w === room.width && h === room.height)) return;
      room.width = w;
      room.height = h;
      if (view !== "free") return;
      resize();
      announce();
      render(now);
    },
    dispose() {
      controls.dispose();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) o.geometry.dispose();
        if (o instanceof THREE.Sprite) o.material.map?.dispose();
        if (o.layers.mask === 1 << GUIDES) for (const m of [(o as THREE.Mesh).material].flat()) m?.dispose();
      });
      materials.forEach((m) => m.dispose());
      helper.dispose();
      sun.shadow.map?.dispose();
      if (!shared) release(renderer);
    },
  };
}

/**
 * Une image par scène (au milieu du plan), dessinée l'une après l'autre avec un seul moteur 3D
 * pour que l'écran reste fluide. Renvoie de quoi arrêter.
 */
export function renderThumbnails(format: string, scenes: { key: string; timeline: Timeline }[], onImage: (key: string, url: string) => void) {
  const [width, height] = RES[format] ?? RES["16:9"];
  const scale = 192 / Math.max(width, height);
  let renderer: THREE.WebGLRenderer | null = null;
  let timer = 0;
  let next = 0;
  const step = () => {
    const scene = scenes[next++];
    if (!scene) return stop();
    try {
      renderer ??= makeRenderer(Math.round(width * scale), Math.round(height * scale));
      const stage = createStage(scene.timeline, format, { a: "", b: "" }, renderer);
      stage.render(scene.timeline.seconds / 2);
      onImage(scene.key, renderer.domElement.toDataURL("image/jpeg", 0.85));
      stage.dispose();
    } catch {
      // Pas de 3D sur cet appareil : la liste reste utilisable sans images.
      return stop();
    }
    timer = window.setTimeout(step, 16);
  };
  const stop = () => {
    window.clearTimeout(timer);
    if (renderer) release(renderer);
    renderer = null;
    next = scenes.length;
  };
  timer = window.setTimeout(step, 60);
  return stop;
}

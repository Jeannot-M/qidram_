"""Réunit les previz d'un film (scene-01.blend, scene-02.blend…) dans un seul fichier Blender.

Chaque scène du film devient une scène Blender (« Scene 01 », « Scene 02 »…), avec ses blocs,
sa caméra et son animation : on passe de l'une à l'autre avec le sélecteur de scène en haut à droite.

    blender -b --factory-startup -P previz-assemble.py -- <dossier> <film.blend>
"""
import glob
import os
import sys

import bpy

folder, out = sys.argv[sys.argv.index("--") + 1:][:2]
files = sorted(glob.glob(os.path.join(folder, "scene-[0-9][0-9].blend")))
first = bpy.context.scene
done = []
for path in files:
    n = os.path.basename(path)[6:8]
    with bpy.data.libraries.load(path, link=False) as (src, dst):
        dst.scenes = list(src.scenes[:1])
    sc = dst.scenes[0]
    if sc is None:
        continue
    sc.name = "Scene %s" % n
    done.append(sc.name)
if done and first.name not in done:
    bpy.data.scenes.remove(first)
bpy.ops.wm.save_as_mainfile(filepath=out)
print("ASSEMBLE_OK", len(done), out)


# ---------- « Film complet » : les 15 scènes à la suite dans une seule scène ----------
# Chaque scène est copiée loin des autres (1 km d'écart) et décalée dans le temps ;
# des marqueurs de la timeline passent d'une caméra à l'autre. Espace = tout le film.
def shift_action(owner, frames):
    ad = owner.animation_data
    if not (ad and ad.action):
        return
    slot_id = ad.action_slot.identifier if ad.action_slot else None
    act = ad.action.copy()
    ad.action = act
    slot = next((s for s in act.slots if s.identifier == slot_id), act.slots[0] if len(act.slots) else None)
    if slot is not None:
        ad.action_slot = slot
    for layer in act.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                for fc in bag.fcurves:
                    for kp in fc.keyframe_points:
                        kp.co.x += frames
                        kp.handle_left.x += frames
                        kp.handle_right.x += frames


scenes = [bpy.data.scenes[n] for n in done]
if scenes:
    src0 = scenes[0]
    film = bpy.data.scenes.new("Film complet")
    film.render.engine = src0.render.engine
    film.render.fps = src0.render.fps
    film.render.resolution_x, film.render.resolution_y = src0.render.resolution_x, src0.render.resolution_y
    film.world = src0.world
    for attr in ("light", "color_type", "show_shadows", "show_cavity", "background_type"):
        setattr(film.display.shading, attr, getattr(src0.display.shading, attr))
    offset = 0
    for i, sc in enumerate(scenes):
        coll = bpy.data.collections.new(sc.name)
        film.collection.children.link(coll)
        root = bpy.data.objects.new("POS_" + sc.name.replace(" ", "_"), None)
        coll.objects.link(root)
        root.location = (i * 1000.0, 0, 0)
        copies = {}
        for o in sc.objects:
            n = o.copy()
            if o.type == "CAMERA":
                n.data = o.data.copy()
                n.data.clip_end = 300.0
                shift_action(n.data, offset)
            shift_action(n, offset)
            coll.objects.link(n)
            copies[o] = n
        for o, n in copies.items():
            n.parent = copies.get(o.parent, root)
            if o.parent is None:
                n.matrix_parent_inverse.identity()
            for con in n.constraints:
                if getattr(con, "target", None) in copies:
                    con.target = copies[con.target]
        cam = copies.get(sc.camera)
        m = film.timeline_markers.new(sc.name, frame=offset + 1)
        m.camera = cam
        if i == 0:
            film.camera = cam
        offset += sc.frame_end - sc.frame_start + 1
    film.frame_start, film.frame_end = 1, offset
    film.frame_current = 1
    # Le fichier s'ouvre sur le film complet, en vue caméra.
    for w in bpy.data.window_managers[0].windows:
        w.scene = film
        for area in w.screen.areas:
            if area.type == "VIEW_3D":
                area.spaces[0].region_3d.view_perspective = "CAMERA"
                area.spaces[0].shading.type = "SOLID"
                area.spaces[0].shading.color_type = "MATERIAL"
    bpy.ops.wm.save_as_mainfile(filepath=out)
    print("FILM_OK", film.frame_end, "images", len(film.timeline_markers), "marqueurs")

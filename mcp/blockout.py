"""CyberJungle previz block-out helpers for Blender (bpy), v1.0.0.

Paste into a Blender Python run (hosted 3D Jutsu, or `blender -b -P`), then call
the helpers. Conventions: metres, Z up, characters face -Y at rotation 0,
every object's origin is at its feet/base. Times are given in seconds.

    setup_scene(seconds=8, fps=24, res=(1280, 720))
    hero = make_character("HERO_cihan", cap="orange", location=(0, 0, 0))
    case = make_prop("PROP_case", "box", (0.45, 0.12, 0.32), "yellow", hero,
                     offset=(0.3, -0.05, 0.75))
    car = make_vehicle("VEH_car", location=(3, 0, 0))
    cam = add_camera("CAM_main", lens=24, location=(0, -8, 6))
    track_to(cam, hero, height=1.5)
    key(hero, 0, loc=(0, 0, 0)); key(hero, 4, loc=(0, -20, 0))   # 5 m/s
    render_mp4("/tmp/shot01.mp4")
"""
import math

import bmesh
import bpy
from mathutils import Vector

COLOURS = {
    "red": (0.80, 0.05, 0.05), "green": (0.10, 0.65, 0.20), "black": (0.02, 0.02, 0.02),
    "orange": (0.95, 0.55, 0.05), "white": (0.92, 0.92, 0.92), "yellow": (0.95, 0.80, 0.05),
    "tan": (0.72, 0.58, 0.38), "blue": (0.25, 0.40, 0.80), "magenta": (0.90, 0.10, 0.70),
    "grey": (0.45, 0.45, 0.45), "darkgrey": (0.22, 0.22, 0.22), "lightgrey": (0.70, 0.70, 0.70),
    "purple": (0.50, 0.25, 0.75), "teal": (0.10, 0.55, 0.55),
}


def mat(colour):
    """Flat material named after a COLOURS key (or pass an (r, g, b) tuple)."""
    if isinstance(colour, str):
        name, rgb = "PV_" + colour, COLOURS[colour]
    else:
        rgb = tuple(colour)
        name = "PV_%02x%02x%02x" % tuple(int(c * 255) for c in rgb)
    m = bpy.data.materials.get(name)
    if m is None:
        m = bpy.data.materials.new(name)
        m.diffuse_color = (rgb[0], rgb[1], rgb[2], 1.0)
    return m


def sec(seconds, fps=None):
    """Seconds to frame number (frame 1 = 0 s)."""
    fps = fps or bpy.context.scene.render.fps
    return int(round(seconds * fps)) + 1


def _link(obj, location, parent):
    bpy.context.scene.collection.objects.link(obj)
    obj.location = location
    if parent is not None:
        obj.parent = parent
    return obj


def _face_key(normal):
    if normal.y < -0.5:
        return "front"
    if normal.y > 0.5:
        return "back"
    if abs(normal.x) > 0.5:
        return "side"
    return "top" if normal.z > 0.5 else "bottom"


def box(name, size, location=(0, 0, 0), colour="grey", faces=None, parent=None):
    """Box with its origin at the centre of its base.

    faces: optional dict with keys front/back/side/top/bottom -> colour, for
    face-coded characters. front is -Y, back is +Y, side is +-X.
    """
    sx, sy, sz = size
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * sx, v.co.y * sy, (v.co.z + 0.5) * sz))
    mesh = bpy.data.meshes.new(name)
    if faces:
        names = []
        bm.normal_update()
        for f in bm.faces:
            c = faces.get(_face_key(f.normal), faces.get("side", colour))
            m = mat(c)
            if m.name not in names:
                names.append(m.name)
                mesh.materials.append(m)
            f.material_index = names.index(m.name)
    else:
        mesh.materials.append(mat(colour))
    bm.to_mesh(mesh)
    bm.free()
    return _link(bpy.data.objects.new(name, mesh), location, parent)


def cylinder(name, radius, depth, location=(0, 0, 0), colour="yellow", parent=None, axis="Z"):
    """Cylinder with its origin at its centre. axis: the direction it points along."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=radius, radius2=radius, depth=depth)
    mesh = bpy.data.meshes.new(name)
    mesh.materials.append(mat(colour))
    bm.to_mesh(mesh)
    bm.free()
    obj = _link(bpy.data.objects.new(name, mesh), location, parent)
    if axis == "X":
        obj.rotation_euler = (0, math.radians(90), 0)
    elif axis == "Y":
        obj.rotation_euler = (math.radians(90), 0, 0)
    return obj


def empty(name, location=(0, 0, 0), parent=None):
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_size = 0.2
    return _link(obj, location, parent)


def make_character(name, height=1.75, kid=False, cap="orange", location=(0, 0, 0), facing_deg=0.0):
    """Two-block character, no arms. Returns the root empty (pivot at the feet).

    Body: front red, sides green, back black. Head: front green, sides red,
    back black, coloured top cap. Animate the root for moves and turns; use
    pose() to sit, crouch or lean.
    """
    root = empty(name, location)
    root.rotation_euler = (0, 0, math.radians(facing_deg))
    if kid:
        body_size, head_size, base = (0.38, 0.24, 0.95), (0.24, 0.25, 0.27), 1.22
        if height > 1.5:
            height = 1.22
    else:
        body_size, head_size, base = (0.45, 0.28, 1.45), (0.22, 0.24, 0.26), 1.71
    k = height / base
    body_size = tuple(s * k for s in body_size)
    head_size = tuple(s * k for s in head_size)
    body = box(name + "_body", body_size, (0, 0, 0), parent=root,
               faces={"front": "red", "side": "green", "back": "black", "top": "green", "bottom": "black"})
    box(name + "_head", head_size, (0, 0, body_size[2]), parent=body,
        faces={"front": "green", "side": "red", "back": "black", "top": cap, "bottom": "black"})
    root["previz_body"] = body.name
    return root


def pose(character, seconds, squash=1.0, lean_deg=0.0):
    """Key a sit/crouch (squash 0.6-0.7) or a lean on a character's body block."""
    body = bpy.data.objects[character["previz_body"]]
    f = sec(seconds)
    body.scale = (1.0, 1.0, squash)
    body.rotation_euler = (math.radians(lean_deg), 0, 0)
    body.keyframe_insert("scale", frame=f)
    body.keyframe_insert("rotation_euler", frame=f)


def make_prop(name, kind="box", size=(0.3, 0.3, 0.3), colour="yellow", parent=None, offset=(0, -0.25, 1.0)):
    """One primitive in a loud colour, parented to a character at hand height.

    kind "box": size = (x, y, z). kind "cylinder": size = (radius, depth).
    offset is relative to the character's feet; -Y is in front of the body.
    """
    if kind == "cylinder":
        return cylinder(name, size[0], size[1], offset, colour, parent)
    return box(name, size, offset, colour, parent=parent)


def make_vehicle(name, length=4.5, width=1.8, height=1.4, colour="blue", location=(0, 0, 0), facing_deg=0.0):
    """Box car facing -Y: body, cabin, wheels, yellow headlight strip, red tail-lights."""
    root = empty(name, location)
    root.rotation_euler = (0, 0, math.radians(facing_deg))
    wheel_r = 0.33
    body_h = height * 0.45
    light_z = wheel_r + body_h * 0.45
    box(name + "_body", (width, length, body_h), (0, 0, wheel_r), colour, parent=root)
    box(name + "_cabin", (width * 0.9, length * 0.45, height * 0.4), (0, length * 0.05, wheel_r + body_h),
        "lightgrey", parent=root)
    for i, (x, y) in enumerate(((1, 1), (-1, 1), (1, -1), (-1, -1))):
        cylinder("%s_wheel%d" % (name, i), wheel_r, 0.22, (x * width / 2, y * length * 0.32, wheel_r),
                 "black", parent=root, axis="X")
    box(name + "_headlights", (width * 0.8, 0.04, 0.12), (0, -length / 2 - 0.02, light_z), "yellow", parent=root)
    for i, x in enumerate((-1, 1)):
        box("%s_tail%d" % (name, i), (0.3, 0.04, 0.14), (x * width * 0.3, length / 2 + 0.02, light_z),
            "red", parent=root)
    return root


def key(obj, seconds, loc=None, rot_deg=None, scale=None):
    """Keyframe location / rotation (degrees, XYZ) / scale at a time in seconds."""
    f = sec(seconds)
    if loc is not None:
        obj.location = loc
        obj.keyframe_insert("location", frame=f)
    if rot_deg is not None:
        obj.rotation_euler = tuple(math.radians(a) for a in rot_deg)
        obj.keyframe_insert("rotation_euler", frame=f)
    if scale is not None:
        obj.scale = scale
        obj.keyframe_insert("scale", frame=f)


def add_camera(name="CAM_main", lens=24.0, location=(0, -8, 2), rot_deg=(80, 0, 0), make_active=True):
    data = bpy.data.cameras.new(name)
    data.lens = lens
    data.clip_end = 2000.0
    cam = _link(bpy.data.objects.new(name, data), location, None)
    cam.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    if make_active:
        bpy.context.scene.camera = cam
    return cam


def key_lens(cam, seconds, lens):
    cam.data.lens = lens
    cam.data.keyframe_insert("lens", frame=sec(seconds))


def _aim_at(cam, aim):
    con = cam.constraints.new("TRACK_TO")
    con.target = aim
    con.track_axis = "TRACK_NEGATIVE_Z"
    con.up_axis = "UP_Y"
    return con


def track_to(cam, target, height=1.5):
    """Aim the camera at a point `height` above the target's feet."""
    aim = empty(cam.name + "_aim", (0, 0, height), parent=target)
    _aim_at(cam, aim)
    return aim


def orbit_rig(name, centre, radius=5.0, height=1.6, lens=35.0):
    """Camera on a pivot at `centre`; key the pivot's Z rotation to orbit."""
    pivot = empty(name + "_pivot", centre)
    cam = add_camera(name, lens=lens, location=(0, -radius, height), rot_deg=(90, 0, 0))
    cam.parent = pivot
    aim = empty(name + "_aim", (centre[0], centre[1], centre[2] + 1.2))
    _aim_at(cam, aim)
    return pivot, cam


def setup_scene(seconds=8, fps=24, res=(1280, 720), clear=True, ground=200.0):
    """Flat Workbench look, light grey world, frame range for the shot length."""
    scene = bpy.context.scene
    if clear:
        for obj in list(scene.objects):
            bpy.data.objects.remove(obj, do_unlink=True)
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.render.fps = fps
    scene.frame_start = 1
    scene.frame_end = int(round(seconds * fps))
    scene.render.resolution_x, scene.render.resolution_y = res
    scene.render.resolution_percentage = 100
    sh = scene.display.shading
    sh.light = "STUDIO"
    sh.color_type = "MATERIAL"
    sh.show_shadows = True
    sh.show_cavity = True
    sh.background_type = "WORLD"
    if scene.world is None:
        scene.world = bpy.data.worlds.new("PV_world")
    scene.world.color = (0.62, 0.62, 0.62)
    if ground:
        box("ENV_ground", (ground, ground, 0.1), (0, 0, -0.1), "darkgrey")
    return scene


def render_mp4(path):
    """Render the frame range to one H.264 MP4 at `path`."""
    r = bpy.context.scene.render
    if hasattr(r.image_settings, "media_type"):  # Blender 5.0+
        r.image_settings.media_type = "VIDEO"
    r.image_settings.file_format = "FFMPEG"
    r.ffmpeg.format = "MPEG4"
    r.ffmpeg.codec = "H264"
    r.filepath = str(path)
    bpy.ops.render.render(animation=True)
    return str(path)


def render_still(path, seconds=0.0):
    """Render one PNG frame, for a quick check or a contact sheet."""
    scene = bpy.context.scene
    scene.frame_set(sec(seconds))
    r = scene.render
    if hasattr(r.image_settings, "media_type"):
        r.image_settings.media_type = "IMAGE"
    r.image_settings.file_format = "PNG"
    r.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    return str(path)

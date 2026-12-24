# Blender sans fenêtre : créer un maillage, l'éclairer, le photographier
import bpy, numpy as np, math, os
from mathutils import Vector
def neuve():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; s.render.engine = "CYCLES"; s.cycles.device = "CPU"; s.cycles.samples = 24; s.cycles.use_denoising = True; s.cycles.denoiser = "OPENIMAGEDENOISE"
    s.render.threads_mode = "AUTO"; s.view_settings.view_transform = "AgX"; s.view_settings.look = "AgX - Medium High Contrast"; s.cycles.max_bounces = 4
    w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; bg = w.node_tree.nodes.get("Background") or w.node_tree.nodes.new("ShaderNodeBackground"); bg.inputs[0].default_value = (0.05, 0.045, 0.07, 1); bg.inputs[1].default_value = 1.0
    return s
def P(v):  # Y en haut → Z en haut
    v = np.asarray(v, float); return np.stack([v[..., 0], -v[..., 2], v[..., 1]], -1)
def maille(nom, V, F, mat=None, lisse=True, sub=0, uv=None):
    m = bpy.data.meshes.new(nom); m.from_pydata(P(V).tolist(), [], [list(map(int, f)) for f in F]); m.update()
    if lisse: m.polygons.foreach_set("use_smooth", [True] * len(m.polygons))
    o = bpy.data.objects.new(nom, m); bpy.context.scene.collection.objects.link(o)
    if mat: m.materials.append(mat)
    if sub: s = o.modifiers.new("sub", "SUBSURF"); s.levels = s.render_levels = sub
    return o
def matiere(nom, coul, r=0.5, metal=0.0, sss=0.0, cc=0.0):
    m = bpy.data.materials.new(nom); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]
    c = tuple(coul) if not isinstance(coul, str) else tuple(((int(coul[i:i+2], 16) / 255) / 12.92 if int(coul[i:i+2], 16) / 255 <= 0.04045 else ((int(coul[i:i+2], 16) / 255 + 0.055) / 1.055) ** 2.4) for i in (1, 3, 5))
    b.inputs["Base Color"].default_value = (*c[:3], 1); b.inputs["Roughness"].default_value = r; b.inputs["Metallic"].default_value = metal
    if sss: b.inputs["Subsurface Weight"].default_value = sss; b.inputs["Subsurface Radius"].default_value = (0.05, 0.02, 0.012); b.inputs["Subsurface Scale"].default_value = 0.4
    if cc: b.inputs["Coat Weight"].default_value = cc; b.inputs["Coat Roughness"].default_value = 0.03
    return m
def lampe(pos, vers, force, taille, coul=(1, 1, 1)):
    l = bpy.data.lights.new("l", "AREA"); l.energy = force; l.size = taille; l.color = coul; o = bpy.data.objects.new("l", l); bpy.context.scene.collection.objects.link(o)
    o.location = Vector(P(pos).tolist()); d = Vector(P(vers).tolist()) - o.location; o.rotation_euler = d.to_track_quat("-Z", "Y").to_euler(); return o
def studio(h=1.0):
    lampe((-2.2, 3.0, 3.4), (0, h, 0), 190, 1.6, (1, 0.94, 0.86)); lampe((3.0, 1.6, 2.6), (0, h, 0), 45, 2.4, (0.8, 0.86, 1)); lampe((2.0, 2.6, -2.8), (0, h, 0), 190, 1.0, (1, 0.68, 0.85)); lampe((-2.4, 2.2, -2.6), (0, h, 0), 90, 1.0, (0.7, 0.8, 1))
def photo(chemin, pos, vers, fov=26, l=560, h=800):
    s = bpy.context.scene; c = bpy.data.objects.get("cam")
    if not c: c = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); s.collection.objects.link(c); s.camera = c
    c.data.sensor_fit = "VERTICAL"; c.data.angle = math.radians(fov); c.location = Vector(P(pos).tolist()); d = Vector(P(vers).tolist()) - c.location; c.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    s.render.resolution_x, s.render.resolution_y = l, h; s.render.filepath = chemin; s.render.image_settings.file_format = "PNG"; bpy.ops.render.render(write_still=True)

def garder(chemin):
    import os
    os.makedirs(os.path.dirname(chemin), exist_ok=True); bpy.ops.wm.save_as_mainfile(filepath=chemin, compress=True, copy=True)
def camera(pos, vers, fov=26, l=560, h=800):
    s = bpy.context.scene; c = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); s.collection.objects.link(c); s.camera = c
    c.data.sensor_fit = "VERTICAL"; c.data.angle = math.radians(fov); c.location = Vector(P(pos).tolist()); d = Vector(P(vers).tolist()) - c.location; c.rotation_euler = d.to_track_quat("-Z", "Y").to_euler(); s.render.resolution_x, s.render.resolution_y = l, h

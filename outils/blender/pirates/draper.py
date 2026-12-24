# drapé d'un vêtement dans un Blender en arrière-plan : blender -b --factory-startup -P draper_pc.py -- entree.npz sortie.npz
import bpy, sys, json, time, numpy as np
a = sys.argv[sys.argv.index("--") + 1:]; z = np.load(a[0], allow_pickle=False); p = json.loads(str(z["params"])); t0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
def P(v): v = np.asarray(v, float); return np.stack([v[..., 0], -v[..., 2], v[..., 1]], -1)
def faces(q): return [[int(i) for i in f if i >= 0] for f in q]
def maille(nom, V, F):
    m = bpy.data.meshes.new(nom); m.from_pydata(P(V).tolist(), [], F); m.update(); o = bpy.data.objects.new(nom, m); bpy.context.scene.collection.objects.link(o); return o
s = bpy.context.scene; n = int(p.get("images", 40)); s.frame_start = 1; s.frame_end = n
c = maille("col", z["cV"], faces(z["cF"])); c.modifiers.new("col", "COLLISION"); c.collision.thickness_outer = p.get("collision", .005); c.collision.thickness_inner = .02; c.collision.cloth_friction = p.get("friction", 6)
o = maille("t", z["V"], faces(z["F"])); g = o.vertex_groups.new(name="pin")
for i, w in enumerate(z["pin"]):
    if w > 0: g.add([i], float(w), "REPLACE")
sub = int(p.get("sub", 2))
if sub: q = o.modifiers.new("sub", "SUBSURF"); q.levels = q.render_levels = sub
k = o.modifiers.new("tissu", "CLOTH"); t = k.settings; t.quality = int(p.get("qualite", 7)); t.mass = p.get("masse", .3); r = p.get("raideur", 12); t.tension_stiffness = t.compression_stiffness = r; t.shear_stiffness = r * .4; t.bending_stiffness = p.get("flexion", .6); t.air_damping = 1.5
t.vertex_group_mass = "pin"; t.pin_stiffness = p.get("epingle", 1); t.shrink_min = t.shrink_max = -p.get("ample", .1); t.effector_weights.gravity = p.get("gravite", 1)
k.collision_settings.distance_min = p.get("collision", .005); k.collision_settings.collision_quality = int(p.get("colq", 4)); k.point_cache.frame_start = 1; k.point_cache.frame_end = n
if p.get("auto"): k.collision_settings.use_self_collision = True; k.collision_settings.self_distance_min = p["auto"]
if p.get("lisser", 2): q = o.modifiers.new("lisse", "SMOOTH"); q.factor = .5; q.iterations = int(p.get("lisser", 2))
for f in range(1, n + 1): s.frame_set(f)
e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = e.to_mesh(); co = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3); F = np.full((len(me.polygons), 4), -1)
for i, q in enumerate(me.polygons): v = list(q.vertices)[:4]; F[i, :len(v)] = v
np.savez_compressed(a[1], V=np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1).astype(np.float32), F=F.astype(np.int32), secondes=time.time() - t0); print("FINI", a[1], len(co), round(time.time() - t0, 1))

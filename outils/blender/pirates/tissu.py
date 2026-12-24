# Le tissu : on coupe un vêtement un peu trop grand, et on le laisse tomber sur le corps (les plis se font tout seuls)
import bpy, numpy as np, time
from scene import P, maille
def draper(nom, V, F, corps_V, corps_F, epingles, images=40, sub=2, ample=0.10, collision=0.004, raideur=12, flexion=0.6, masse=0.3, gravite=1.0, friction=6, pression=0.0, lisser=2, qualite=6):
    s = bpy.context.scene; s.frame_start = 1; s.frame_end = images
    c = maille("collision", corps_V, corps_F); m = c.modifiers.new("col", "COLLISION"); c.collision.thickness_outer = collision; c.collision.thickness_inner = .02; c.collision.cloth_friction = friction
    o = maille(nom, V, F); g = o.vertex_groups.new(name="pin")
    for i, w in enumerate(epingles):
        if w > 0: g.add([i], float(w), "REPLACE")
    if sub: q = o.modifiers.new("sub", "SUBSURF"); q.levels = q.render_levels = sub
    k = o.modifiers.new("tissu", "CLOTH"); t = k.settings; t.quality = qualite; t.mass = masse; t.tension_stiffness = t.compression_stiffness = raideur; t.shear_stiffness = raideur * .4; t.bending_stiffness = flexion; t.air_damping = 1.5
    t.vertex_group_mass = "pin"; t.pin_stiffness = 1; t.shrink_min = -ample; t.shrink_max = -ample; t.effector_weights.gravity = gravite
    if pression: t.use_pressure = True; t.uniform_pressure_force = pression
    k.collision_settings.distance_min = collision; k.collision_settings.collision_quality = 3; k.point_cache.frame_start = 1; k.point_cache.frame_end = images
    if lisser: q = o.modifiers.new("lisse", "SMOOTH"); q.factor = .5; q.iterations = lisser
    d = time.time()
    for f in range(1, images + 1): s.frame_set(f)
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = e.to_mesh(); n = len(me.vertices); co = np.zeros(n * 3); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3); X = np.stack([co[:, 2 - 2] , co[:, 2], -co[:, 1]], 1)
    X = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1); FF = [list(p.vertices) for p in me.polygons]; e.to_mesh_clear(); bpy.data.objects.remove(o); bpy.data.objects.remove(c); print(nom, n, "sommets", round(time.time() - d, 1), "s"); return X, FF

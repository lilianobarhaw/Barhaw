# LES FLUIDES DE L'ÎLE (Blender en arrière-plan) : une vraie simulation de feu et de fumée, puis chaque image éclairée de six côtés.
# Dans le jeu, la fumée réagit ainsi au vrai soleil et aux vraies explosions.
#   blender -b --factory-startup -P fluides_v1.py -- <effet> <dossier>
import bpy, sys, os, math, json, time, random
import numpy as np
quoi, noms, dossier = sys.argv[sys.argv.index("--") + 1:][:3]; os.makedirs(dossier, exist_ok=True)
def faire(nom):
    T0 = time.time()
    E = {  # taille du bac, finesse, images calculées, première gardée, pas entre deux images, sol, réglages
        "explosion": dict(bac=(5.4, 5.4, 5.4), z=2.7, res=160, fin=74, debut=2, sol=False, pas=1.1),
        "boum":      dict(bac=(6.4, 6.4, 5.0), z=2.5, res=160, fin=74, debut=2, sol=True, pas=1.1),
        "fumee":     dict(bac=(4.6, 4.6, 4.6), z=2.3, res=128, fin=74, debut=3, sol=False, pas=1.1),
        "poussiere": dict(bac=(7.0, 7.0, 3.5), z=1.75, res=176, fin=74, debut=2, sol=True, pas=1.1),
        "feu":       dict(bac=(2.2, 2.2, 3.6), z=1.8, res=144, fin=112, debut=46, sol=True, pas=1.0),
    }[nom]
    def dire(*a): open(os.path.join(dossier, nom + ".txt"), "a", encoding="utf-8").write(f"{time.time() - T0:.0f} s " + " ".join(map(str, a)) + "\n")
    if quoi == "calcul":
        bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.fps = 24; S.frame_start = 1; S.frame_end = E["fin"]; col = S.collection; random.seed(7)
        def cube(n, t, p): bpy.ops.mesh.primitive_cube_add(size=1, location=p); o = bpy.context.object; o.name = n; o.scale = t; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); return o
        bac = cube("bac", E["bac"], (0, 0, E["z"])); m = bac.modifiers.new("fluide", "FLUID"); m.fluid_type = "DOMAIN"; d = m.domain_settings; d.domain_type = "GAS"; d.resolution_max = E["res"]; d.cache_type = "ALL"; d.cache_directory = os.path.join(dossier, "v4-" + nom); d.cache_frame_start = 1; d.cache_frame_end = E["fin"]; d.use_adaptive_domain = False
        for b in ("front", "back", "left", "right", "top", "bottom"): setattr(d, "use_collision_border_" + b, b == "bottom" and E["sol"])
        d.use_dissolve_smoke = nom == "feu"; d.use_dissolve_smoke_log = False
        def source(p, r, genre, dens=1.0, temp=1.0, carb=1.0, v=0.0, vit=(0, 0, 0), t=None, forme="sphere", mince=0.12):
            if forme == "sphere": bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=r, location=p)
            elif forme == "anneau": bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=mince, major_segments=64, minor_segments=12, location=p)
            else: bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=mince, location=p)
            o = bpy.context.object; q = o.modifiers.new("fluide", "FLUID"); q.fluid_type = "FLOW"; f = q.flow_settings; f.flow_type = genre; f.flow_behavior = "INFLOW"; f.density = dens; f.temperature = temp; f.fuel_amount = carb; f.surface_distance = 0.6; f.use_initial_velocity = True; f.velocity_normal = v; f.velocity_coord = vit
            if t:
                for im, on in ((max(1, t[0] - 1), False), (t[0], True), (t[1], True), (t[1] + 1, False)):
                    f.use_inflow = on; f.keyframe_insert("use_inflow", frame=im)
            o.hide_render = True; return o
        def bosses(n, r0, r1, haut, *a, **k):
            for i in range(n): b = random.uniform(0, 6.283); e = random.uniform(-0.5, 1.0) if not E["sol"] else random.uniform(0.05, 1); q = r0 * random.uniform(0.35, 1); s = random.uniform(0.6, 1); source((math.cos(b) * q * math.cos(e), math.sin(b) * q * math.cos(e), haut + q * math.sin(e)), r1 * s, *a, **{**k, "vit": tuple(3.2 * v for v in (math.cos(b) * math.cos(e), math.sin(b) * math.cos(e), math.sin(e) + 0.25))})
        if nom == "explosion": d.alpha = 0.35; d.beta = 0.9; d.vorticity = 0.32; d.burning_rate = 0.9; d.flame_smoke = 1.6; d.flame_vorticity = 0.75; d.flame_max_temp = 3.2; d.dissolve_speed = 170; bosses(11, 0.42, 0.30, 2.6, "BOTH", dens=0.6, temp=2.2, carb=2.4, v=4.2, t=(1, 5))
        if nom == "boum": d.alpha = 0.3; d.beta = 1.25; d.vorticity = 0.32; d.burning_rate = 0.85; d.flame_smoke = 1.8; d.flame_vorticity = 0.8; d.flame_max_temp = 3.2; d.dissolve_speed = 170; bosses(12, 0.55, 0.32, 0.35, "BOTH", dens=0.8, temp=2.4, carb=2.6, v=4.6, t=(1, 5)); source((0, 0, 0.16), 0.55, "SMOKE", dens=0.7, temp=0.1, v=5.5, t=(1, 4), forme="anneau", mince=0.14)
        if nom == "fumee": d.alpha = 0.1; d.beta = 0.25; d.vorticity = 0.28; d.dissolve_speed = 190; bosses(9, 0.40, 0.30, 2.2, "SMOKE", dens=1.2, temp=0.5, v=3.0, t=(1, 4))
        if nom == "poussiere": d.alpha = -0.06; d.beta = 0.05; d.vorticity = 0.30; d.dissolve_speed = 190; source((0, 0, 0.20), 0.7, "SMOKE", dens=1.3, temp=0.1, v=6.5, t=(1, 5), forme="anneau", mince=0.20); bosses(9, 0.5, 0.26, 0.2, "SMOKE", dens=1.1, temp=0.2, v=3.4, t=(1, 4))
        if nom == "feu": d.alpha = 0.1; d.beta = 1.5; d.vorticity = 0.18; d.burning_rate = 0.26; d.flame_smoke = 0.15; d.flame_vorticity = 0.55; d.flame_max_temp = 2.4; d.dissolve_speed = 18; source((0, 0, 0.10), 0.42, "FIRE", dens=0.1, temp=1.5, carb=1.6, v=0.6, forme="disque", mince=0.10); source((0.24, 0.1, 0.10), 0.20, "FIRE", dens=0.1, temp=1.9, carb=2.0, v=0.9, forme="disque", mince=0.10); source((-0.2, -0.12, 0.10), 0.16, "FIRE", dens=0.1, temp=1.9, carb=2.0, v=0.9, forme="disque", mince=0.10)
        tex = bpy.data.textures.new("trouble", "CLOUDS"); tex.noise_scale = 0.35
        for o in bpy.data.objects:
            if o != bac and o.modifiers:
                f = o.modifiers[0].flow_settings; f.use_texture = True; f.noise_texture = tex; f.texture_map_type = "AUTO"; f.texture_size = 1.0
                if nom == "feu":
                    f.texture_offset = 0.0; f.keyframe_insert("texture_offset", frame=1); f.texture_offset = 14.0; f.keyframe_insert("texture_offset", frame=E["fin"])
        bpy.context.view_layer.objects.active = bac; bac.select_set(True)
        dire("calcul", E["res"]); r = bpy.ops.fluid.bake_all(); dire("bac prêt", r); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(dossier, "v4-" + nom + ".blend")); return
    bpy.ops.wm.open_mainfile(filepath=os.path.join(dossier, "v4-" + nom + ".blend")); S = bpy.context.scene; col = S.collection; bac = bpy.data.objects["bac"]
    # ---------- la matière : la fumée diffuse la lumière, la flamme en donne
    mt = bpy.data.materials.new("fluide"); mt.use_nodes = True; nt = mt.node_tree; nt.nodes.clear(); N = lambda t, **k: [setattr(x, a, b) for x in [nt.nodes.new(t)] for a, b in k.items()] and x if False else nt.nodes.new(t)
    pv = nt.nodes.new("ShaderNodeVolumePrincipled"); so = nt.nodes.new("ShaderNodeOutputMaterial"); nt.links.new(pv.outputs[0], so.inputs["Volume"])
    ad = nt.nodes.new("ShaderNodeAttribute"); ad.attribute_name = "density"; af = nt.nodes.new("ShaderNodeAttribute"); af.attribute_name = "flame"
    kd = nt.nodes.new("ShaderNodeMath"); kd.operation = "MULTIPLY"; 
    for im, v in {"fumee": ((1, 14), (6, 34), (14, 90), (30, 150), (50, 150), (66, 70), (74, 22)), "poussiere": ((1, 12), (6, 30), (14, 70), (30, 110), (50, 100), (66, 44), (74, 12)), "feu": ((1, 3),), "explosion": ((1, 10), (6, 26), (14, 60), (30, 90), (50, 90), (66, 46), (74, 14)), "boum": ((1, 10), (6, 26), (14, 60), (30, 90), (50, 90), (66, 46), (74, 14))}[nom]: kd.inputs[1].default_value = v; kd.inputs[1].keyframe_insert("default_value", frame=im)
    nt.links.new(ad.outputs["Fac"], kd.inputs[0]); nt.links.new(kd.outputs[0], pv.inputs["Density"]); pv.inputs["Density Attribute"].default_value = ""
    pv.inputs["Color"].default_value = (0.92, 0.92, 0.92, 1); pv.inputs["Anisotropy"].default_value = 0.0; pv.inputs["Blackbody Intensity"].default_value = 0.0; pv.inputs["Emission Color"].default_value = (1, 1, 1, 1)
    ke = nt.nodes.new("ShaderNodeMath"); ke.operation = "POWER"; ke.inputs[1].default_value = 1.6; k2 = nt.nodes.new("ShaderNodeMath"); k2.operation = "MULTIPLY"; k2.inputs[1].default_value = 6.0 if nom == "feu" else 7.0; nt.links.new(af.outputs["Fac"], ke.inputs[0]); nt.links.new(ke.outputs[0], k2.inputs[0]); nt.links.new(k2.outputs[0], pv.inputs["Emission Strength"])
    bac.data.materials.append(mt); V = bpy.context.view_layer
    for g in ("droite", "gauche", "haut", "bas", "avant", "arriere", "flamme"): V.lightgroups.add(name=g)
    bac.lightgroup = "flamme"
    for g, v in (("droite", (1, 0, 0)), ("gauche", (-1, 0, 0)), ("haut", (0, 0, 1)), ("bas", (0, 0, -1)), ("avant", (0, -1, 0)), ("arriere", (0, 1, 0))):
        l = bpy.data.lights.new(g, "SUN"); l.energy = math.pi; l.angle = 0.35; o = bpy.data.objects.new(g, l); col.objects.link(o); import mathutils; o.rotation_euler = mathutils.Vector(v).to_track_quat("Z", "Y").to_euler(); o.lightgroup = g
    c = bpy.data.cameras.new("cam"); c.type = "ORTHO"; c.ortho_scale = max(E["bac"][0], E["bac"][2]); ca = bpy.data.objects.new("cam", c); col.objects.link(ca); ca.location = (0, -12, E["z"]); ca.rotation_euler = (math.pi / 2, 0, 0); S.camera = ca
    R = S.render; R.engine = "CYCLES"; P = bpy.context.preferences.addons["cycles"].preferences; P.compute_device_type = "OPTIX"; P.get_devices(); [setattr(x, "use", x.type == "OPTIX") for x in P.devices]; S.cycles.device = "GPU"; S.cycles.samples = 48; S.cycles.use_denoising = True; S.cycles.denoiser = "OPTIX"; S.cycles.volume_bounces = 6; S.cycles.max_bounces = 8; R.film_transparent = True; R.resolution_x = R.resolution_y = 256; R.resolution_percentage = 100
    w = bpy.data.worlds.new("noir"); S.world = w; w.use_nodes = True
    for x in w.node_tree.nodes:
        if x.type == "BACKGROUND": x.inputs[0].default_value = (0, 0, 0, 1); x.inputs[1].default_value = 0
    im = R.image_settings
    try: im.media_type = "MULTI_LAYER_IMAGE"
    except Exception: pass
    im.file_format = "OPEN_EXR_MULTILAYER"; im.color_depth = "16"; import OpenImageIO as oiio
    n = 64; A = np.zeros((n, 256, 256, 8), np.float32); f = os.path.join(dossier, "tmp-" + nom + ".exr"); R.filepath = f; dire("rendu")
    for i in range(n):
        x = E["debut"] + i * E["pas"]; S.frame_set(int(round(x))); bpy.ops.render.render(write_still=True); I = oiio.ImageInput.open(f); W = {}; k = 0
        while I.seek_subimage(k, 0):
            sp = I.spec(); a = np.asarray(I.read_image(k, 0, 0, sp.nchannels, "float")).reshape(sp.height, sp.width, -1)
            for q, c_ in enumerate(sp.channelnames): W[(I.spec().getattribute("name") or "") + "|" + c_] = a[..., q]
            k += 1
        I.close()
        if i == 0: dire(sorted(W))
        def lire(fin): return next(v for q, v in W.items() if fin in q)
        for q, g in enumerate(("droite", "haut", "arriere", "gauche", "bas", "avant", "flamme")): A[i, ..., q] = next(v for c_, v in W.items() if ("Combined_" + g) in c_ and c_.endswith("R"))
        A[i, ..., 7] = next(v for c_, v in W.items() if "Combined_" not in c_ and "Combined" in c_ and c_.endswith("A"))
        if i % 16 == 0: dire("image", i, "max", [round(float(A[i, ..., q].max()), 2) for q in range(8)])
    os.remove(f); np.savez_compressed(os.path.join(dossier, nom + ".npz"), a=np.uint16(np.clip(A, 0, 8) / 8 * 65535)); dire("fini")

for n_ in noms.split(","):
    try: faire(n_)
    except Exception as e:
        import traceback; open(os.path.join(dossier, n_ + ".txt"), "a", encoding="utf-8").write("ERREUR " + traceback.format_exc() + "\n")
open(os.path.join(dossier, "fini-" + quoi + ".txt"), "w").write("ok")

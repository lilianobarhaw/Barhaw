# Les matières : laine, lin, cuir, bois, laiton, acier (relief et usure faits par calcul)
import bpy, scene
def _n(m, t, **k):
    n = m.node_tree.nodes.new(t)
    for a, v in k.items():
        if a in n.inputs: n.inputs[a].default_value = v
        else: setattr(n, a, v)
    return n
def _coul(h):
    f = lambda x: x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4
    return tuple(f(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5)) + (1,)
def base(nom, coul, r=.6, metal=0, bruit=.12, ech=6, relief=.25, grain=("bruit", 500), sheen=0, usure=0, usure_coul=None, sss=0, dist=.0012):
    m = bpy.data.materials.new(nom); m.use_nodes = True; L = m.node_tree.links; b = m.node_tree.nodes["Principled BSDF"]; c = _coul(coul); b.inputs["Roughness"].default_value = r; b.inputs["Metallic"].default_value = metal
    co = _n(m, "ShaderNodeTexCoord"); gros = _n(m, "ShaderNodeTexNoise", Scale=ech, Detail=6, Roughness=.6); L.new(co.outputs["Object"], gros.inputs["Vector"])
    mx = _n(m, "ShaderNodeMix", data_type="RGBA"); mx.inputs[6].default_value = tuple(x * (1 - bruit * 1.6) for x in c[:3]) + (1,); mx.inputs[7].default_value = tuple(min(1, x * (1 + bruit * 1.4)) for x in c[:3]) + (1,); L.new(gros.outputs["Fac"], mx.inputs[0]); sortie = mx.outputs[2]
    if usure:
        g = _n(m, "ShaderNodeNewGeometry"); rp = _n(m, "ShaderNodeValToRGB"); rp.color_ramp.elements[0].position = .53; rp.color_ramp.elements[1].position = .62; L.new(g.outputs["Pointiness"], rp.inputs[0])
        mu = _n(m, "ShaderNodeMath", operation="MULTIPLY"); L.new(rp.outputs[0], mu.inputs[0]); L.new(gros.outputs["Fac"], mu.inputs[1]); m2 = _n(m, "ShaderNodeMath", operation="MULTIPLY"); m2.inputs[1].default_value = usure * 1.8; L.new(mu.outputs[0], m2.inputs[0])
        mz = _n(m, "ShaderNodeMix", data_type="RGBA"); L.new(m2.outputs[0], mz.inputs[0]); L.new(sortie, mz.inputs[6]); mz.inputs[7].default_value = _coul(usure_coul or "#ffffff"); sortie = mz.outputs[2]
    L.new(sortie, b.inputs["Base Color"])
    t, e = grain
    if t == "bruit": g = _n(m, "ShaderNodeTexNoise", Scale=e, Detail=3); L.new(co.outputs["Object"], g.inputs["Vector"]); h = g.outputs["Fac"]
    elif t == "cuir": g = _n(m, "ShaderNodeTexVoronoi", Scale=e, feature="DISTANCE_TO_EDGE"); L.new(co.outputs["Object"], g.inputs["Vector"]); h = g.outputs["Distance"]
    elif t == "trame":
        w1 = _n(m, "ShaderNodeTexWave", Scale=e, bands_direction="X"); w2 = _n(m, "ShaderNodeTexWave", Scale=e, bands_direction="Y"); w3 = _n(m, "ShaderNodeTexWave", Scale=e, bands_direction="Z"); a1 = _n(m, "ShaderNodeMath", operation="ADD"); a2 = _n(m, "ShaderNodeMath", operation="ADD")
        for w in (w1, w2, w3): L.new(co.outputs["Object"], w.inputs["Vector"])
        L.new(w1.outputs["Fac"], a1.inputs[0]); L.new(w2.outputs["Fac"], a1.inputs[1]); L.new(a1.outputs[0], a2.inputs[0]); L.new(w3.outputs["Fac"], a2.inputs[1]); h = a2.outputs[0]
    elif t == "bois": g = _n(m, "ShaderNodeTexNoise", Scale=e, Detail=6, Distortion=.6); mp = _n(m, "ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1, 1, .06); L.new(co.outputs["Object"], mp.inputs["Vector"]); L.new(mp.outputs[0], g.inputs["Vector"]); h = g.outputs["Fac"]
    bu = _n(m, "ShaderNodeBump", Strength=relief, Distance=dist); L.new(h, bu.inputs["Height"]); L.new(bu.outputs[0], b.inputs["Normal"])
    if sheen: b.inputs["Sheen Weight"].default_value = sheen; b.inputs["Sheen Roughness"].default_value = .4
    if sss: b.inputs["Subsurface Weight"].default_value = sss; b.inputs["Subsurface Radius"].default_value = (.05, .02, .012); b.inputs["Subsurface Scale"].default_value = .4
    return m
laine = lambda c, n="laine": base(n + c, c, .82, bruit=.10, grain=("bruit", 700), relief=.35, sheen=.35, dist=.001)
lin = lambda c, n="lin": base(n + c, c, .78, bruit=.06, grain=("trame", 95), relief=.18, sheen=.15, dist=.0008)
cuir = lambda c, n="cuir": base(n + c, c, .46, bruit=.22, ech=9, grain=("cuir", 170), relief=.35, usure=.55, usure_coul="#a57a52", dist=.0012)
bois = lambda c, n="bois": base(n + c, c, .5, bruit=.3, ech=5, grain=("bois", 60), relief=.35, usure=.3, usure_coul="#c89a63")
laiton = lambda c="#d9a441", n="laiton": base(n + c, c, .28, 1, bruit=.15, ech=14, grain=("bruit", 120), relief=.08, usure=.5, usure_coul="#ffe6a8")
acier = lambda c="#c4ccd6", n="acier": base(n + c, c, .22, 1, bruit=.12, ech=18, grain=("bruit", 160), relief=.06, usure=.5, usure_coul="#ffffff")
galon = lambda c="#e0b04a", n="galon": base(n + c, c, .42, .75, bruit=.12, ech=20, grain=("trame", 160), relief=.6, dist=.0014)
peau = lambda c, n="peau": base(n + c, c, .5, bruit=.05, ech=12, grain=("bruit", 420), relief=.10, sss=.22, dist=.0006)

# la première vague : ce qu'on écrit sur chaque fruit, et ses couleurs
RARETES = {
    "commun": {"nom": "Commun", "rang": 1, "couleur": "#7f9bb3", "clair": "#cfe0ee", "lueur": "rgba(140,180,215,.55)", "rvb": (0.55, 0.70, 0.85)},
    "rare": {"nom": "Rare", "rang": 2, "couleur": "#2f8fff", "clair": "#9fd2ff", "lueur": "rgba(60,150,255,.65)", "rvb": (0.25, 0.60, 1.0)},
    "epique": {"nom": "Épique", "rang": 3, "couleur": "#a04dff", "clair": "#ddb8ff", "lueur": "rgba(170,90,255,.7)", "rvb": (0.66, 0.35, 1.0)},
    "legendaire": {"nom": "Légendaire", "rang": 4, "couleur": "#ff7a1a", "clair": "#ffd08a", "lueur": "rgba(255,130,30,.75)", "rvb": (1.0, 0.52, 0.12)},
    "mythique": {"nom": "Mythique", "rang": 5, "couleur": "#ffc21a", "clair": "#fff0b0", "lueur": "rgba(255,210,70,.85)", "rvb": (1.0, 0.82, 0.30)},
    # les techniques (les reliques) : le jade ; le Haki des rois, unique : le rouge sombre
    "technique": {"nom": "Technique", "rang": 3, "couleur": "#2fd39a", "clair": "#c2f7e1", "lueur": "rgba(60,225,165,.65)", "rvb": (0.25, 0.92, 0.66)},
    "unique": {"nom": "Unique", "rang": 5, "couleur": "#ff3d55", "clair": "#ffc9cf", "lueur": "rgba(255,60,85,.75)", "rvb": (1.0, 0.24, 0.32)},
}
FRUITS = {
    "feu": {"numero": 1, "nom": "Mera Mera no Mi", "pouvoir": "Le fruit du Feu", "type": "Logia", "rarete": "legendaire", "teinte": (1.0, 0.36, 0.06), "fond": (0.34, 0.07, 0.02)},
    "foudre": {"numero": 2, "nom": "Goro Goro no Mi", "pouvoir": "Le fruit de la Foudre", "type": "Logia", "rarete": "legendaire", "teinte": (0.35, 0.70, 1.0), "fond": (0.04, 0.09, 0.30)},
    "explosion": {"numero": 3, "nom": "Bomu Bomu no Mi", "pouvoir": "Le fruit de l'Explosion", "type": "Paramecia", "rarete": "rare", "teinte": (1.0, 0.30, 0.05), "fond": (0.26, 0.06, 0.03)},
    # lot 1
    "caoutchouc": {"numero": 4, "nom": "Gomu Gomu no Mi", "pouvoir": "Le fruit du Caoutchouc", "type": "Paramecia", "rarete": "mythique", "teinte": (1.0, 0.30, 0.16), "fond": (0.30, 0.05, 0.04)},
    "tenebres": {"numero": 5, "nom": "Yami Yami no Mi", "pouvoir": "Le fruit des Ténèbres", "type": "Logia", "rarete": "mythique", "teinte": (0.62, 0.30, 1.0), "fond": (0.11, 0.03, 0.24)},
    "seisme": {"numero": 6, "nom": "Gura Gura no Mi", "pouvoir": "Le fruit du Séisme", "type": "Paramecia", "rarete": "mythique", "teinte": (0.40, 0.85, 1.0), "fond": (0.03, 0.13, 0.22)},
    "glace": {"numero": 7, "nom": "Hie Hie no Mi", "pouvoir": "Le fruit de la Glace", "type": "Logia", "rarete": "legendaire", "teinte": (0.55, 0.85, 1.0), "fond": (0.04, 0.12, 0.28)},
    "magma": {"numero": 8, "nom": "Magu Magu no Mi", "pouvoir": "Le fruit du Magma", "type": "Logia", "rarete": "legendaire", "teinte": (1.0, 0.33, 0.05), "fond": (0.30, 0.05, 0.01)},
    "lumiere": {"numero": 9, "nom": "Pika Pika no Mi", "pouvoir": "Le fruit de la Lumière", "type": "Logia", "rarete": "legendaire", "teinte": (1.0, 0.85, 0.35), "fond": (0.28, 0.18, 0.03)},
    # lot 2
    "operation": {"numero": 10, "nom": "Ope Ope no Mi", "pouvoir": "Le fruit de l'Opération", "type": "Paramecia", "rarete": "mythique", "teinte": (0.36, 0.78, 1.0), "fond": (0.03, 0.12, 0.23)},
    "sable": {"numero": 11, "nom": "Suna Suna no Mi", "pouvoir": "Le fruit du Sable", "type": "Logia", "rarete": "legendaire", "teinte": (0.91, 0.70, 0.35), "fond": (0.23, 0.15, 0.03)},
    "resurrection": {"numero": 12, "nom": "Yomi Yomi no Mi", "pouvoir": "Le fruit de la Résurrection", "type": "Paramecia", "rarete": "epique", "teinte": (0.55, 1.0, 0.69), "fond": (0.04, 0.16, 0.10)},
    "fil": {"numero": 13, "nom": "Ito Ito no Mi", "pouvoir": "Le fruit du Fil", "type": "Paramecia", "rarete": "legendaire", "teinte": (1.0, 0.44, 0.71), "fond": (0.23, 0.04, 0.13)},
    "eclosion": {"numero": 14, "nom": "Hana Hana no Mi", "pouvoir": "Le fruit de l'Éclosion", "type": "Paramecia", "rarete": "epique", "teinte": (0.72, 0.49, 1.0), "fond": (0.13, 0.06, 0.23)},
    "decoupage": {"numero": 15, "nom": "Bara Bara no Mi", "pouvoir": "Le fruit du Découpage", "type": "Paramecia", "rarete": "rare", "teinte": (1.0, 0.36, 0.30), "fond": (0.26, 0.05, 0.05)},
    # lot 3
    "phenix": {"numero": 16, "nom": "Tori Tori no Mi, modèle Phénix", "pouvoir": "Le fruit du Phénix", "type": "Zoan mythique", "rarete": "legendaire", "teinte": (0.30, 0.82, 1.0), "fond": (0.03, 0.14, 0.24)},
    "mochi": {"numero": 17, "nom": "Mochi Mochi no Mi", "pouvoir": "Le fruit du Mochi", "type": "Paramecia", "rarete": "legendaire", "teinte": (1.0, 0.72, 0.84), "fond": (0.24, 0.10, 0.15)},
    "fumee": {"numero": 18, "nom": "Moku Moku no Mi", "pouvoir": "Le fruit de la Fumée", "type": "Logia", "rarete": "epique", "teinte": (1.0, 0.62, 0.52), "fond": (0.16, 0.13, 0.14)},
    "ombre": {"numero": 19, "nom": "Kage Kage no Mi", "pouvoir": "Le fruit des Ombres", "type": "Paramecia", "rarete": "epique", "teinte": (0.58, 0.36, 1.0), "fond": (0.07, 0.03, 0.14)},
    "imitation": {"numero": 20, "nom": "Mane Mane no Mi", "pouvoir": "Le fruit de l'Imitation", "type": "Paramecia", "rarete": "rare", "teinte": (0.72, 0.86, 1.0), "fond": (0.07, 0.11, 0.17)},
    "poids": {"numero": 21, "nom": "Kilo Kilo no Mi", "pouvoir": "Le fruit du Poids", "type": "Paramecia", "rarete": "commun", "teinte": (0.86, 0.80, 0.66), "fond": (0.12, 0.11, 0.10)},
    # lot 4
    "dragon": {"numero": 22, "nom": "Uo Uo no Mi, modèle Seiryu", "pouvoir": "Le fruit du Dragon azur", "type": "Zoan mythique", "rarete": "mythique", "teinte": (0.25, 0.95, 0.85), "fond": (0.02, 0.16, 0.18)},
    "amour": {"numero": 23, "nom": "Mero Mero no Mi", "pouvoir": "Le fruit de l'Amour", "type": "Paramecia", "rarete": "legendaire", "teinte": (1.0, 0.45, 0.68), "fond": (0.24, 0.05, 0.12)},
    "fantome": {"numero": 24, "nom": "Horo Horo no Mi", "pouvoir": "Le fruit des Fantômes", "type": "Paramecia", "rarete": "epique", "teinte": (0.82, 0.72, 1.0), "fond": (0.11, 0.08, 0.20)},
    "leopard": {"numero": 25, "nom": "Neko Neko no Mi, modèle Léopard", "pouvoir": "Le fruit du Léopard", "type": "Zoan", "rarete": "epique", "teinte": (1.0, 0.74, 0.25), "fond": (0.22, 0.13, 0.02)},
    "bulles": {"numero": 26, "nom": "Awa Awa no Mi", "pouvoir": "Le fruit des Bulles", "type": "Paramecia", "rarete": "rare", "teinte": (0.60, 0.90, 1.0), "fond": (0.04, 0.13, 0.20)},
    "glissant": {"numero": 27, "nom": "Sube Sube no Mi", "pouvoir": "Le fruit du Glissant", "type": "Paramecia", "rarete": "commun", "teinte": (1.0, 0.66, 0.78), "fond": (0.20, 0.08, 0.12)},
    # lot 5
    "chant": {"numero": 28, "nom": "Uta Uta no Mi", "pouvoir": "Le fruit du Chant", "type": "Paramecia", "rarete": "mythique", "teinte": (1.0, 0.70, 0.80), "fond": (0.24, 0.08, 0.14)},
    "repulsion": {"numero": 29, "nom": "Nikyu Nikyu no Mi", "pouvoir": "Le fruit de la Répulsion", "type": "Paramecia", "rarete": "legendaire", "teinte": (0.62, 0.84, 1.0), "fond": (0.05, 0.12, 0.24)},
    "magnetisme": {"numero": 30, "nom": "Jiki Jiki no Mi", "pouvoir": "Le fruit du Magnétisme", "type": "Paramecia", "rarete": "epique", "teinte": (0.72, 0.55, 1.0), "fond": (0.12, 0.06, 0.22)},
    "girafe": {"numero": 31, "nom": "Ushi Ushi no Mi, modèle Girafe", "pouvoir": "Le fruit de la Girafe", "type": "Zoan", "rarete": "rare", "teinte": (1.0, 0.80, 0.42), "fond": (0.22, 0.14, 0.04)},
    "cire": {"numero": 32, "nom": "Doru Doru no Mi", "pouvoir": "Le fruit de la Cire", "type": "Paramecia", "rarete": "rare", "teinte": (1.0, 0.86, 0.60), "fond": (0.22, 0.15, 0.06)},
    "glouton": {"numero": 33, "nom": "Baku Baku no Mi", "pouvoir": "Le fruit du Glouton", "type": "Paramecia", "rarete": "commun", "teinte": (0.60, 0.95, 0.50), "fond": (0.06, 0.16, 0.05)},
    # lot 6
    "loup": {"numero": 34, "nom": "Inu Inu no Mi, modèle Okuchi no Makami", "pouvoir": "Le fruit du Loup gardien", "type": "Zoan mythique", "rarete": "legendaire", "teinte": (0.70, 0.88, 1.0), "fond": (0.06, 0.12, 0.24)},
    "jouet": {"numero": 35, "nom": "Hobi Hobi no Mi", "pouvoir": "Le fruit du Jouet", "type": "Paramecia", "rarete": "epique", "teinte": (1.0, 0.62, 0.25), "fond": (0.22, 0.08, 0.04)},
    "serpent": {"numero": 36, "nom": "Hebi Hebi no Mi, modèle Yamata no Orochi", "pouvoir": "Le fruit du Serpent à huit têtes", "type": "Zoan mythique", "rarete": "epique", "teinte": (0.45, 0.95, 0.45), "fond": (0.03, 0.14, 0.05)},
    "lame": {"numero": 37, "nom": "Supa Supa no Mi", "pouvoir": "Le fruit de la Lame", "type": "Paramecia", "rarete": "rare", "teinte": (0.80, 0.88, 1.0), "fond": (0.07, 0.10, 0.16)},
    "axolotl": {"numero": 38, "nom": "Sara Sara no Mi, modèle Axolotl", "pouvoir": "Le fruit de l'Axolotl", "type": "Zoan", "rarete": "rare", "teinte": (1.0, 0.66, 0.80), "fond": (0.20, 0.07, 0.13)},
    "pinceau": {"numero": 39, "nom": "Fude Fude no Mi", "pouvoir": "Le fruit du Pinceau", "type": "Paramecia", "rarete": "commun", "teinte": (1.0, 0.82, 0.40), "fond": (0.10, 0.08, 0.06)},
    # lot 7
    "or": {"numero": 40, "nom": "Goru Goru no Mi", "pouvoir": "Le fruit de l'Or", "type": "Paramecia", "rarete": "epique", "teinte": (1.0, 0.80, 0.30), "fond": (0.26, 0.16, 0.02)},
    "vampire": {"numero": 41, "nom": "Batto Batto no Mi, modèle Vampire", "pouvoir": "Le fruit du Vampire", "type": "Zoan mythique", "rarete": "epique", "teinte": (1.0, 0.22, 0.38), "fond": (0.20, 0.02, 0.08)},
    "humain": {"numero": 42, "nom": "Hito Hito no Mi", "pouvoir": "Le fruit de l'Humain", "type": "Zoan", "rarete": "rare", "teinte": (1.0, 0.82, 0.48), "fond": (0.22, 0.14, 0.05)},
    "papier": {"numero": 43, "nom": "Pasa Pasa no Mi", "pouvoir": "Le fruit du Papier", "type": "Logia", "rarete": "rare", "teinte": (1.0, 0.94, 0.78), "fond": (0.16, 0.13, 0.09)},
    "couture": {"numero": 44, "nom": "Nui Nui no Mi", "pouvoir": "Le fruit de la Couture", "type": "Paramecia", "rarete": "commun", "teinte": (0.85, 0.75, 1.0), "fond": (0.12, 0.08, 0.18)},
    "bison": {"numero": 45, "nom": "Ushi Ushi no Mi, modèle Bison", "pouvoir": "Le fruit du Bison", "type": "Zoan", "rarete": "commun", "teinte": (0.95, 0.72, 0.50), "fond": (0.16, 0.10, 0.06)},
    # lot 8
    "assemblage": {"numero": 46, "nom": "Gasha Gasha no Mi", "pouvoir": "Le fruit de l'Assemblage", "type": "Paramecia", "rarete": "epique", "teinte": (1.0, 0.66, 0.30), "fond": (0.18, 0.10, 0.05)},
    "nue": {"numero": 47, "nom": "Tori Tori no Mi, modèle Nue", "pouvoir": "Le fruit du Nue", "type": "Zoan mythique", "rarete": "epique", "teinte": (0.66, 0.40, 1.0), "fond": (0.09, 0.04, 0.20)},
    "ame": {"numero": 48, "nom": "Kyara Kyara no Mi", "pouvoir": "Le fruit de l'Âme", "type": "Paramecia", "rarete": "rare", "teinte": (0.45, 0.75, 1.0), "fond": (0.04, 0.10, 0.24)},
    "clone": {"numero": 49, "nom": "Peke Peke no Mi", "pouvoir": "Le fruit du Clone", "type": "Paramecia", "rarete": "commun", "teinte": (0.45, 1.0, 0.80), "fond": (0.03, 0.16, 0.12)},
    "vision": {"numero": 50, "nom": "Bijo Bijo no Mi", "pouvoir": "Le fruit de la Vision", "type": "Paramecia", "rarete": "commun", "teinte": (1.0, 0.80, 0.42), "fond": (0.22, 0.14, 0.04)},
}
# LES TECHNIQUES : chacune a sa relique (un objet inventé, dessiné comme un fruit). « nom » : la technique, « pouvoir » : sa relique,
# « type » : sa famille. Elles passent par les mêmes outils que les fruits (genre « technique » : d'autres titres, d'autres dossiers).
TECHNIQUES = {
    "observation": {"numero": 1, "nom": "Haki de l'observation", "pouvoir": "Le masque à l'œil de lumière", "type": "Haki", "rarete": "technique", "teinte": (0.80, 0.90, 1.0), "fond": (0.06, 0.09, 0.16)},
    "armement": {"numero": 2, "nom": "Haki de l'armement", "pouvoir": "Le gantelet noir", "type": "Haki", "rarete": "technique", "teinte": (1.0, 0.25, 0.20), "fond": (0.16, 0.03, 0.04)},
    "rois": {"numero": 3, "nom": "Haki des rois", "pouvoir": "La couronne brisée", "type": "Haki", "rarete": "unique", "teinte": (1.0, 0.20, 0.25), "fond": (0.18, 0.02, 0.05)},
    "rokushiki": {"numero": 4, "nom": "Rokushiki", "pouvoir": "Le sceau à six faces", "type": "Style de combat", "rarete": "technique", "teinte": (0.70, 0.85, 1.0), "fond": (0.07, 0.10, 0.15)},
    "sabres": {"numero": 5, "nom": "Les sabres", "pouvoir": "La lame plantée", "type": "Style de combat", "rarete": "technique", "teinte": (0.75, 0.88, 1.0), "fond": (0.06, 0.10, 0.16)},
    "jambe": {"numero": 6, "nom": "La jambe noire", "pouvoir": "La botte chauffée à blanc", "type": "Style de combat", "rarete": "technique", "teinte": (1.0, 0.45, 0.12), "fond": (0.24, 0.07, 0.02)},
    "karate": {"numero": 7, "nom": "Karaté des hommes-poissons", "pouvoir": "La goutte d'eau figée", "type": "Style de combat", "rarete": "technique", "teinte": (0.40, 0.80, 1.0), "fond": (0.03, 0.12, 0.24)},
    "cyborg": {"numero": 8, "nom": "Le cyborg", "pouvoir": "Le cœur mécanique", "type": "Corps", "rarete": "technique", "teinte": (1.0, 0.62, 0.30), "fond": (0.18, 0.10, 0.05)},
    "rumble": {"numero": 9, "nom": "La Rumble Ball", "pouvoir": "La boîte d'apothicaire", "type": "Corps", "rarete": "technique", "teinte": (1.0, 0.70, 0.30), "fond": (0.20, 0.12, 0.04)},
    "electro": {"numero": 10, "nom": "L'électro", "pouvoir": "Le croc de lune", "type": "Corps", "rarete": "technique", "teinte": (0.50, 0.80, 1.0), "fond": (0.04, 0.10, 0.24)},
    "tir": {"numero": 11, "nom": "Le tir d'élite", "pouvoir": "La fronde du tireur", "type": "Arme", "rarete": "technique", "teinte": (0.60, 1.0, 0.55), "fond": (0.06, 0.15, 0.06)},
    "clima": {"numero": 12, "nom": "Le Clima-Tact", "pouvoir": "Le sceptre aux trois bulles", "type": "Arme", "rarete": "technique", "teinte": (0.55, 0.78, 1.0), "fond": (0.05, 0.10, 0.22)},
    "okama": {"numero": 13, "nom": "L'Okama Kenpo", "pouvoir": "Les chaussons à pointes de fer", "type": "Style de combat", "rarete": "technique", "teinte": (1.0, 0.60, 0.80), "fond": (0.22, 0.07, 0.14)},
}
for _t in TECHNIQUES.values():
    _t["genre"] = "technique"
assert not set(TECHNIQUES) & set(FRUITS)
FRUITS.update(TECHNIQUES)


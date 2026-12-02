# la première vague : ce qu'on écrit sur chaque fruit, et ses couleurs
RARETES = {
    "commun": {"nom": "Commun", "rang": 1, "couleur": "#7f9bb3", "clair": "#cfe0ee", "lueur": "rgba(140,180,215,.55)", "rvb": (0.55, 0.70, 0.85)},
    "rare": {"nom": "Rare", "rang": 2, "couleur": "#2f8fff", "clair": "#9fd2ff", "lueur": "rgba(60,150,255,.65)", "rvb": (0.25, 0.60, 1.0)},
    "epique": {"nom": "Épique", "rang": 3, "couleur": "#a04dff", "clair": "#ddb8ff", "lueur": "rgba(170,90,255,.7)", "rvb": (0.66, 0.35, 1.0)},
    "legendaire": {"nom": "Légendaire", "rang": 4, "couleur": "#ff7a1a", "clair": "#ffd08a", "lueur": "rgba(255,130,30,.75)", "rvb": (1.0, 0.52, 0.12)},
    "mythique": {"nom": "Mythique", "rang": 5, "couleur": "#ffc21a", "clair": "#fff0b0", "lueur": "rgba(255,210,70,.85)", "rvb": (1.0, 0.82, 0.30)},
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
}

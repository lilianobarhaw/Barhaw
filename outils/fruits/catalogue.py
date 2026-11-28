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
}

# planche des essais : une ligne par fruit, ses vues côte à côte, sur le fond sombre de la salle
import sys
from PIL import Image, ImageDraw, ImageFont
B = "/mnt/user-data/uploads/Barhaw-3D/rendus/fruits/"
sortie, fruits = sys.argv[1], sys.argv[2:]
vues = ["000", "030", "054", "078"]
T = 400
W = Image.new("RGB", (T * len(vues), T * len(fruits)), (14, 16, 24))
d = ImageDraw.Draw(W)
f = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 22)
for r, fr in enumerate(fruits):
    for c, v in enumerate(vues):
        try:
            im = Image.open(f"{B}{fr}-essai/{v}.png").convert("RGBA").resize((T, T), Image.LANCZOS)
        except Exception as e:
            continue
        W.paste(im, (c * T, r * T), im)
    d.text((8, r * T + 6), fr, fill=(255, 255, 0), font=f)
W.save(sortie, quality=88)
print(W.size)

# aperçu d'une vue d'un fruit dans la salle (avec son exposition de compo.py) : python3 essai_vue.py fruit vue sortie
import sys
sys.path.insert(0, "/home/claude/fruits")
import numpy as np
from PIL import Image
from compo import Salle, poser_fruit, image_tour, tonemap
fruit, i, sortie = sys.argv[1], int(sys.argv[2]), sys.argv[3]
S = Salle(fruit, False)
img = S.fond(t=1.0) + S.poussiere(1.0, devant=False)
img, _ = poser_fruit(img, image_tour(fruit, i), fruit, i, rar=S.rar, teinte=S.teinte)
img = img + S.poussiere(1.0, devant=True)
out = np.clip(tonemap(img), 0, 1)
Image.fromarray(np.round(out * 255).astype(np.uint8)).crop((240, 140, 840, 740)).save(sortie, quality=90)

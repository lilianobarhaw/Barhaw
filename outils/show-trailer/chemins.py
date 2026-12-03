# Où sont les fichiers. Les gros fichiers de travail (queue.yuv, rendu/, avant.npy…) ne sont pas dans le dépôt :
# on dit où ils sont avec SHOW_TRAILER_TRAVAIL (par défaut : ce dossier).
import os
ICI = os.path.dirname(os.path.abspath(__file__))
TRAVAIL = os.environ.get("SHOW_TRAILER_TRAVAIL", ICI)
DEPOT = os.path.abspath(os.path.join(ICI, "..", ".."))

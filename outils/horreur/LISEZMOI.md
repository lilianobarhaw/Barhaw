# Les 20 sons d'horreur (`/obs?horreur`)

La récompense de points de chaîne « Son d'horreur » (300 points chez Liliano) fait passer un de ces sons dans son enceinte. Les fichiers du site sont dans `son/horreur/` (`.ogg` en Opus, `.mp3` en secours).

## D'où ils viennent (banque Artlist, licence de Liliano)

Les sons d'origine ne sont pas dans le dépôt : sur son PC, `Documents/Barhaw-3D/son/horreur/brut/`.

| Fichier | Son Artlist |
|---|---|
| feral | Selkor Studio · Jump Scares – Feral Scream |
| breathless | Selkor Studio · Jump Scares – Breathless Scream |
| piano | Just Sound Effects · Jump Scares – Scream and Piano Impact |
| horrifying | Just Sound Effects · Don't Panic – Cinematic Impact with Scream |
| torture | Marcello Del Monaco · Horror Genre Collection – Man Screams Loudly 02 |
| femme | Marcello Del Monaco · Horror Genre Collection – Female Screaming 03 |
| terreur | Alex Cummings · Evil Horror – Woman screaming in terror |
| enfants | Artlist Original · Children Choir – Group Jump Scare |
| violon | Epic Stock Media · Infiltration Thriller – Mangled Violin Impact, Spooky |
| getout | Apple Hill Studios · Cartoon Holidays – Scare House Voice, Get Out, Whispering, Echo |
| crossover | Glitchedtones · Paranormal – Whooshing Whisper, It's Time to Cross Over |
| rire-enfant | John Silke · Haunted House – Boy Laughing, Eerie |
| sorciere | Vadi Sound · Witch Cauldron – Witch Scream Laugh, Cackling |
| souffle | Articulated Sounds · The Lungs – Throaty Breath, Gasp, Scary Exhale, Agony |
| bebe | Lukas Tvrdon · Monster, DeadBaby, quick and evil, painful voice 02 |
| demon | Marcello Del Monaco · Monsters Foley – Beastly Demon Growl |
| rugissement | SoundBits · Monster Mash – Demon Roar, Throaty |
| zombie | Céline Woodburn · Zombie Voice – Female Snarling, Throaty |
| poing | Lukas Tvrdon · Angry Doors – Door, Wood, Antique Bedroom, Bang Fist |
| porte | SpillAudio · On the Threshold – Creaky Old Wooden Door |
| couteau | Articulated Sounds · Brutal – Blade Sharpening, Chilling Scrapes |
| tronconneuse | InspectorJ · Power Tools – Chainsaw, Revving, Close Up |
| boite | Artlist Original · Dark Times – Creepy Music Box |
| os | Borrtex · Hollywood Foley – Bone Cracks, Multiple Bones, Breaking |
| pas | Fly Sound · Step it Up – Footsteps, Man in Boots on Stairs |

## Les refaire

`HORREUR_BRUT=<dossier des sons d'origine> python3 outils/horreur/pack.py <dossier de sortie>` (Python 3 avec numpy et scipy, et ffmpeg), puis copier les `.ogg` et les `.mp3` dans `son/horreur/` et augmenter `VERSION_HORREUR` dans `js/obs-peur.js`.

# Nova Cybel — Document de conception (refonte complète)

Date : 2026-12-08 · Statut : approuvé par le porteur du projet (« ok on y va »)

## 1. Intention

Refaire complètement « Nova Cybel » (ancienne version : un seul `index.html`, Three.js r128) en un vrai
projet web : un grand jeu en monde ouvert 3D jouable sur navigateur (PC et mobile), en solo ou en
multijoueur hébergé par l'appareil qui crée la partie.

**Promesse joueur :** « Je suis Bee, un robot qui se réveille seul sur une planète immense ; je deviens
le maître d'un élément, je construis ma base avec ce que je récolte, et je libère Nova Cybel boss après
boss, avec Plumo à mes côtés. »

### Éléments conservés de l'original
- Bee, un robot qui se réveille (amnésique).
- Plumo, l'autruche immortelle (rose pâle/lavande), adoptée contre un **cristal doré**, qui suit,
  combat et creuse des trésors.
- Le monde s'appelle Nova Cybel.

### Retiré (propriété intellectuelle de Hasbro)
Bumblebee, Autobot, Energon, logos et look de la franchise. Remplacés par des noms originaux
(monnaie / énergie = **Novium**). Bee peut se transformer en véhicule (genre « robot transformable »,
design original : petit rallye compact, pas de Camaro).

## 2. Objectifs / non-objectifs / anti-objectifs

**Objectifs**
- Monde de 9 × 9 km (81 km²), généré à partir d'une graine, identique pour tous, avec 8 régions
  (plaines, forêt, désert, pics enneigés, volcan, marais, côte, canyon de cristal) + vallée centrale,
  villages, ruines, points d'intérêt, océan en bordure.
- Choix d'1 pouvoir élémentaire sur 4 (Feu, Glace, Foudre, Terre), chacun avec 4 capacités + améliorations,
  et capacités universelles débloquées par l'histoire (transformation véhicule, double saut propulsé,
  planeur, scanner).
- Histoire principale en 4 actes, 8 boss + boss final, ~100 quêtes (principales + secondaires générées
  par village), collectibles (fragments de mémoire), cible de durée ≈ 60 h pour 100 %.
- Des dizaines d'espèces de créatures (passives, neutres, hostiles, jour/nuit) et des centaines d'objets
  (ressources, matériaux, pièces de construction, équipement par paliers, consommables, trophées).
- Récolte (arbres cassables, roches, minerais), fabrication, construction libre par blocs (plusieurs
  formes et matériaux) + mobilier utile (établi, forge, lit, coffre, lampe).
- Vraies collisions : arbres, rochers, bâtiments, blocs construits, créatures.
- Personnalisation du robot : 3 couleurs, nom, 5 curseurs à budget de points
  (Taille, Résistance, Force, Puissance, Vitesse) avec aperçu 3D.
- Menus complets : titre, solo (emplacements de mondes), multijoueur (héberger / rejoindre),
  personnalisation, options, pause, terminal (inventaire, fabrication, compétences, quêtes, carte,
  bestiaire, Plumo).
- Mobile : joystick virtuel, caméra tactile, boutons d'action, qualité graphique adaptée.
- Animations procédurales, VFX (particules, ondes de choc, traînées, éclairs, bloom), cycle jour/nuit,
  météo par région, audio procédural.

**Non-objectifs**
- Pas de serveur dédié ni de compte en ligne.
- Pas d'assets propriétaires ; tout est procédural (géométrie, icônes, sons).

**Anti-objectifs** (échec même si « ça marche »)
- Un monde vide ou répétitif ; des personnages en cubes non travaillés.
- Moins de 30 i/s sur un téléphone récent en qualité Basse.
- Toute ressemblance avec la marque Transformers.

## 3. Contraintes
- Hébergement statique (GitHub Pages) → aucune logique serveur.
- Multijoueur : WebRTC pair-à-pair ; le navigateur de l'hôte fait autorité sur le monde ; la mise en
  relation passe par des relais publics gratuits (Trystero, stratégie Nostr par défaut).
- Versions vérifiées le 2026-12-08 : three 0.187.0, vite 8.4.2, typescript 7.0.2, trystero 0.27.0.
  `THREE.Clock` est déprécié (r183) → `THREE.Timer`. WebGLRenderer + EffectComposer (WebGPURenderer
  encore expérimental selon la doc three.js).

## 4. Approches envisagées
| Approche | Avantages | Inconvénients |
| --- | --- | --- |
| **A. Vite + TypeScript + Three.js, monde procédural streamé, collisions maison (retenue)** | Léger, tourne sur mobile, monde géant possible, déploiement GitHub Pages | Tout le contenu à générer par code |
| B. Moteur physique Rapier pour tout | Physique réaliste | Des centaines de milliers d'arbres : trop coûteux en mémoire/CPU sur 81 km² |
| C. Moteur natif (Unity/Godot) exporté web | Outils riches | Plus « juste un fichier GitHub », builds lourds, mobile web médiocre |

Choix : **A**. Collisions : relief (heightfield) + grille spatiale de cylindres/boîtes.

## 5. Architecture
```
src/
  core/      moteur : rendu, post-process, boucle, entrées, audio, réglages, stockage, événements, bruit/RNG
  world/     génération (fonction de hauteur + biomes partagée), worker de chunks, terrain LOD,
             végétation instanciée, eau, ciel, météo, villages/POI, collisions
  entities/  Bee (modèle + contrôleur + animation + véhicule), Plumo, créatures (instanciées, animées
             en vertex shader), boss, PNJ, projectiles
  game/      orchestrateur, combat, capacités, inventaire, fabrication, construction, quêtes, histoire,
             progression, sauvegarde
  data/      objets, recettes, créatures, biomes, capacités, quêtes, dialogues
  vfx/       système de particules GPU-instancié, effets (ondes, traînées, éclairs, télégraphes)
  net/       session Trystero, protocole hôte/clients
  ui/        menus, HUD, terminal, contrôles tactiles, icônes procédurales
```

### Monde
- Coordonnées en mètres, monde centré en (0,0), bornes ±4 500 m, niveau de la mer y = 0.
- Régions : centres fixés (avec gigue) ; poids des régions par distance douce → hauteur et couleurs
  mélangées aux frontières. Atténuation en bord de carte → océan.
- Terrain en chunks de 128 m, 4 niveaux de détail selon la distance, jupes anti-fissures ; géométrie
  et placements calculés dans un Web Worker.
- Objets du décor déterministes par chunk (hash) ; rendu par `InstancedMesh` globaux par type avec LOD
  (proche détaillé / loin simplifié) ; herbe uniquement autour du joueur.
- Arbres cassés et blocs posés stockés dans la sauvegarde du monde (arbres repoussent après un délai).

### Créatures
- Une géométrie fusionnée par espèce avec attribut « partie » (corps, pattes, tête, queue, ailes) ;
  animation dans le vertex shader (marche, attaque, flash de dégât) → 1 appel de rendu par espèce.
- IA par état (errer, fuir, poursuivre, attaquer, revenir), activité jour/nuit, apparition autour des
  joueurs selon le biome.

### Multijoueur
- Salle Trystero `appId = "nova-cybel/zaflo817"`, code de salle à 6 caractères + mot de passe optionnel.
- L'hôte simule créatures et monde, persiste les données de chaque joueur (clé = userId Trystero).
- Messages : hello/welcome, état joueur (15 Hz), créatures (10 Hz, quantifié), coups, modifications du
  monde, effets, chat, heure. Jusqu'à 8 joueurs.
- Le solo utilise exactement le même chemin (hôte sans pairs).

### Sauvegardes
- IndexedDB : métadonnées du monde, modifications, joueurs. Sauvegarde auto toutes les 60 s et en
  quittant. Profil robot en localStorage.

### Qualité graphique
Préréglages Basse / Moyenne / Haute / Ultra (ratio de pixels, distance de vue, ombres, bloom, herbe),
mobile → Basse par défaut.

## 6. Histoire (résumé)
- **Prologue — L'Éveil** : Bee se réveille dans le Caveau de l'Éveil (vallée centrale), rencontre Orbis
  (sphère gardienne), apprend les bases, adopte Plumo (cristal doré), village d'Aube.
- **Acte I — Les Éléments** : le Sanctuaire des Éléments, choix de l'élément, déblocage de la
  transformation ; boss 1 : **Le Broyeur**.
- **Acte II — Les Fragments du Cœur** : 7 fragments du Cœur de Cybel gardés par 7 boss :
  Sylvaroth (forêt), Scorpéon (désert), Hydrax (marais), Glaciarque (pics), Krakoral (côte),
  Prismaraigne (canyon), Magmorr (volcan). Ordre libre, filtré par niveau et capacités.
- **Acte III — Le Néant** : la Citadelle du Néant s'ouvre au centre ; boss final **Vorax le Dévoreur**
  (3 phases). L'après-jeu continue (exploration, construction, collectibles).

## 7. Décisions laissées au constructeur (prises par Claude)
- Langue du jeu : français.
- Taille de la grille de construction : 1 m (blocs), robot ≈ 2,4 m.
- Nombres exacts d'espèces/objets/quêtes et équilibrage : définis dans `src/data/`.
- Tests : Vitest pour la logique (monde déterministe, inventaire, fabrication, quêtes, collisions),
  Playwright pour un test de fumée navigateur.

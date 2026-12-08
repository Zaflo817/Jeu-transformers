# Nova Cybel — Plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refonte complète de Nova Cybel en jeu monde ouvert 3D (81 km²) solo + multijoueur P2P, jouable PC/mobile, déployé sur GitHub Pages.

**Architecture:** Vite + TypeScript + Three.js (WebGLRenderer + EffectComposer). Monde procédural déterministe (graine) streamé en chunks calculés dans un Web Worker ; tout le décor et les créatures sont instanciés. Le jeu tourne toujours en mode « hôte » (solo = hôte sans pairs) ; les clients répliquent.

**Tech Stack:** three 0.187.0, vite 8.4.2, typescript 7.0.2, trystero 0.27.0, vitest (dernière stable), Playwright préinstallé.

**Spec:** `docs/superpowers/specs/2026-12-08-nova-cybel-design.md`

## Global Constraints
- Monde : bornes ±4 500 m, mer y = 0, chunks de 128 m.
- Aucune référence Transformers (Bumblebee, Autobot, Energon). Monnaie : Novium.
- `THREE.Timer` (pas `Clock`), imports `three/addons/...`, `BufferGeometryUtils.mergeGeometries`.
- Toute l'aléa de génération passe par le RNG/bruit seedés (`src/core/noise.ts`).
- Textes du jeu en français.
- Budget : < 300 appels de rendu en Haute, ≥ 30 i/s mobile en Basse.

## Review Focus
1. Sauvegarde corrompue / ancienne version dans IndexedDB → le menu doit rester utilisable (monde ignoré + message), jamais d'écran noir.
2. Joueur qui tombe sous le terrain ou sort de la carte → replacé au sol / bloqué au bord.
3. Hôte qui quitte en multijoueur → les clients reviennent au menu avec un message.
4. Inventaire plein lors d'une récolte → l'objet tombe au sol (ou message), pas de perte silencieuse.
5. Rotation/redimensionnement mobile et perte de contexte WebGL → la vue se recale, pas de crash.

---

### Task 1: Squelette du projet, outillage, déploiement
**Files:** `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.ts`, `src/styles/*.css`, `.github/workflows/deploy.yml`, `README.md`, `.gitignore`
- [ ] Installer les versions exactes ci-dessus ; scripts `dev`, `build` (`tsc --noEmit && vite build`), `test` (vitest), `e2e`.
- [ ] `vite.config.ts` : `base: './'` (fonctionne sur GitHub Pages quel que soit le nom du dépôt), worker format `es`.
- [ ] Workflow GitHub Actions : build + `actions/deploy-pages`.
- [ ] Vérifier : `npm run build` réussit.

### Task 2: Noyau — bruit, RNG, événements, réglages, stockage
**Files:** `src/core/{noise,rng,events,settings,storage,math}.ts`, `tests/noise.test.ts`, `tests/storage.test.ts`
**Interfaces:** Produces `createNoise2D(seed): (x,y)=>number` (−1..1), `mulberry32(seed)`, `hash2(x,z,seed): number` (0..1), `EventBus<T>` (`on/off/emit`), `Settings` (quality, volumes, sensi, fov, touch), `WorldStore` (`list(), load(id), save(world), remove(id)`).
- [ ] Test : même graine → mêmes valeurs ; graines différentes → valeurs différentes ; `hash2` ∈ [0,1).
- [ ] Test : `WorldStore.load` sur un JSON invalide renvoie `null` (Review Focus 1).

### Task 3: Génération du monde (fonction partagée)
**Files:** `src/world/worldgen.ts`, `src/data/biomes.ts`, `tests/worldgen.test.ts`
**Interfaces:** `class WorldGen { constructor(seed); height(x,z): number; biomeAt(x,z): BiomeId; sample(x,z): {h, biome, weights, color} ; regions: Region[]; pois: Poi[] }`.
- [ ] Tests : bord de carte (±4 500) sous l'eau ; centre (vallée) au-dessus de l'eau ; les 8 biomes présents sur une grille 64×64 ; déterminisme.

### Task 4: Terrain streamé + worker + collisions
**Files:** `src/world/{chunkWorker,terrain,props,collision,water,sky}.ts`
**Interfaces:** `Terrain.update(camPos)`, `Terrain.heightAt(x,z)`, `Collision.addCircle/addBox/remove`, `Collision.resolve(pos, radius, height): {grounded, groundY}`.
- [ ] Test (`tests/collision.test.ts`) : un cercle repousse un point qui le pénètre ; un joueur peut se tenir sur une boîte.

### Task 5: Bee — modèle, contrôleur, animation, véhicule, caméra, entrées (clavier/souris/tactile)
**Files:** `src/entities/bee/{model,controller,animator,vehicle}.ts`, `src/core/{input,camera}.ts`
- [ ] Vérif navigateur : marcher, sauter, se transformer, collisions avec arbres.

### Task 6: Rendu — post-process, qualité, ciel jour/nuit, météo, eau
### Task 7: Données — objets (≥ 300), recettes, créatures (≥ 36), capacités, quêtes
**Files:** `src/data/*.ts`, `tests/data.test.ts`
- [ ] Test : ≥ 300 objets aux id uniques ; chaque recette référence des objets existants ; ≥ 36 espèces ; chaque quête référence des objets/espèces existants.
### Task 8: Inventaire, fabrication, équipement, progression
**Files:** `src/game/{inventory,crafting,progression}.ts`, `tests/inventory.test.ts`
- [ ] Tests : empilement, inventaire plein → `add` renvoie le reste (Review Focus 4), fabrication consomme les ingrédients.
### Task 9: Créatures instanciées + IA + combat + Plumo + boss
### Task 10: Capacités élémentaires + VFX
### Task 11: Construction et récolte
### Task 12: Quêtes, histoire, PNJ, villages
**Files:** `src/game/quests.ts`, `tests/quests.test.ts` (objectif tuer/collecter/aller → progression → récompense)
### Task 13: UI — menus, HUD, terminal, tactile, icônes
### Task 14: Multijoueur Trystero + sauvegardes du monde
- [ ] Hôte quitte → clients au menu (Review Focus 3).
### Task 15: QA navigateur (desktop + mobile), perf, build, push, PR

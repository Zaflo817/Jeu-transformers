// Contexte partagé entre les systèmes de jeu + événements typés (UI, audio, quêtes, réseau écoutent).
import type * as THREE from 'three';
import type { EventBus } from '../core/events';
import type { RenderPipeline } from '../core/renderer';
import type { World } from '../world/world';
import type { Vfx } from '../vfx/vfx';
import type { CombatWorld, Combatant, DamageElement, Hit, Projectiles } from './combat';
import type { CameraRig } from './cameraRig';
import type { CreatureManager, Creature } from '../entities/creatures/creatures';

export interface GameEvents extends Record<string, unknown> {
  damageNumber: { pos: THREE.Vector3; amount: number; crit?: boolean; kind: 'deal' | 'take' | 'heal' | 'energy'; element?: DamageElement };
  creatureKilled: { c: Creature; owner?: string };
  creatureHit: { c: Creature; amount: number; owner?: string };
  playerHurt: { amount: number; element: DamageElement };
  playerDied: Record<string, never>;
  playerRespawned: Record<string, never>;
  meleeSwing: { pos: THREE.Vector3; yaw: number; reach: number; power: number; hitCreature: boolean };
  abilityCast: { id: string; element: string };
  sfx: { id: string; pos?: THREE.Vector3; vol?: number; pitch?: number };
  toast: { text: string; kind?: 'info' | 'good' | 'warn' | 'loot' | 'quest' | 'level' };
  bossStart: { id: string };
  bossPhase: { id: string; phase: number };
  bossDefeated: { id: string };
  bossLeft: { id: string };
  levelUp: { level: number };
  loot: { id: string; n: number };
  action: { kind: string; target?: string; n?: number };
}

export interface GameCtx {
  world: World;
  rp: RenderPipeline;
  cam: CameraRig;
  vfx: Vfx;
  combat: CombatWorld;
  projectiles: Projectiles;
  creatures: CreatureManager;
  bus: EventBus<GameEvents>;
  /** Inflige un coup à n'importe quel combattant (chiffres, événements, mort). Renvoie les dégâts réels. */
  deal(target: Combatant, h: Hit): number;
  /** Gel de l'action (« hitstop ») en secondes. */
  hitstop(t: number): void;
  /** Secousse de caméra + punch de FOV. */
  shake(trauma: number, fov?: number): void;
  readonly time: number;
  /** Identifiant du joueur local (butin, quêtes). */
  readonly localId: string;
  mobile: boolean;
}

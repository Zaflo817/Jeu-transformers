// Entrées (codes physiques : ZQSD en AZERTY = WASD en QWERTY) : clavier/souris (verrouillage du pointeur) et tactile (écrit par ui/touch.ts) → intentions de jeu.

export type Action =
  | 'jump' | 'attack' | 'ability1' | 'ability2' | 'ability3' | 'ability4' | 'interact' | 'transform'
  | 'build' | 'menu' | 'map' | 'pause' | 'rotate' | 'remove' | 'sprint' | 'scan' | 'chat' | 'quests' | 'mount' | 'boost' | 'aim';

const KEYMAP: Record<string, Action> = {
  Space: 'jump', KeyE: 'interact', KeyF: 'interact', KeyT: 'transform', KeyB: 'build', KeyI: 'menu', Tab: 'menu',
  KeyM: 'map', Escape: 'pause', KeyR: 'rotate', KeyX: 'remove', ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyQ: 'scan',
  Enter: 'chat', KeyJ: 'quests', KeyC: 'mount', KeyV: 'boost', Digit1: 'ability1', Digit2: 'ability2', Digit3: 'ability3', Digit4: 'ability4',
};

export class Input {
  /** Déplacement analogique (-1..1), x = droite, y = avant. */
  readonly move = { x: 0, y: 0 };
  /** Rotation caméra accumulée depuis la dernière lecture (pixels). */
  look = { x: 0, y: 0 };
  zoom = 0;
  hotbarDelta = 0;
  hotbarSelect = -1;
  private held = new Set<Action>();
  private pressed = new Set<Action>();
  private keys = new Set<string>();
  touchMove = { x: 0, y: 0, active: false };
  pointerLocked = false;
  enabled = true;
  /** Mode « texte » : le chat ou un champ a le focus. */
  typing = false;
  sensitivity = 1;
  invertY = false;
  usingTouch = false;
  mouse = { x: 0, y: 0 };

  constructor(private canvas: HTMLCanvasElement) {
    addEventListener('keydown', (e) => {
      if (this.typing) return;
      if (e.code === 'Tab') e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      const a = KEYMAP[e.code];
      if (a) this.press(a);
      if (e.code.startsWith('Digit')) {
        const n = Number(e.code.slice(5));
        if (n >= 5 && n <= 9) this.hotbarSelect = n - 5;
      }
    });
    addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      const a = KEYMAP[e.code];
      if (a) this.held.delete(a);
    });
    addEventListener('blur', () => { this.keys.clear(); this.held.clear(); });
    canvas.addEventListener('mousedown', (e) => {
      this.usingTouch = false;
      if (!this.pointerLocked && this.enabled) { this.requestLock(); }
      if (e.button === 0) this.press('attack');
      if (e.button === 2) { this.press('aim'); this.press('remove'); }
    });
    addEventListener('mouseup', (e) => {
      if (e.button === 0) this.held.delete('attack');
      if (e.button === 2) { this.held.delete('aim'); this.held.delete('remove'); }
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      this.mouse.x = e.clientX; this.mouse.y = e.clientY;
      if (!this.pointerLocked) return;
      this.look.x += e.movementX;
      this.look.y += e.movementY;
    });
    addEventListener('wheel', (e) => {
      if (!this.pointerLocked) return;
      if (this.keys.has('ControlLeft') || this.keys.has('AltLeft')) this.zoom += Math.sign(e.deltaY);
      else this.hotbarDelta += Math.sign(e.deltaY);
    }, { passive: true });
    document.addEventListener('pointerlockchange', () => { this.pointerLocked = document.pointerLockElement === canvas; });
    addEventListener('touchstart', () => { this.usingTouch = true; }, { passive: true });
  }

  requestLock(): void {
    if (this.usingTouch) return;
    try { const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined; p?.catch?.(() => {}); } catch { /* ignore */ }
  }
  exitLock(): void { if (document.pointerLockElement) document.exitPointerLock(); }

  press(a: Action): void { this.held.add(a); this.pressed.add(a); }
  release(a: Action): void { this.held.delete(a); }

  /** Appelé une fois par image avant la logique de jeu. */
  poll(): void {
    let x = 0, y = 0;
    if (!this.typing) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    }
    if (this.touchMove.active) { x = this.touchMove.x; y = this.touchMove.y; }
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    this.move.x = x; this.move.y = y;
  }

  /** Vrai une seule fois après l'appui. */
  consume(a: Action): boolean {
    if (!this.enabled && a !== 'pause' && a !== 'menu' && a !== 'map' && a !== 'chat') { this.pressed.delete(a); return false; }
    const v = this.pressed.has(a);
    this.pressed.delete(a);
    return v;
  }
  isHeld(a: Action): boolean { return this.enabled && this.held.has(a); }
  takeLook(): { x: number; y: number } {
    const l = { x: this.look.x * this.sensitivity, y: this.look.y * this.sensitivity * (this.invertY ? -1 : 1) };
    this.look.x = 0; this.look.y = 0;
    return l;
  }
  endFrame(): void {
    this.pressed.clear();
    this.hotbarDelta = 0;
    this.hotbarSelect = -1;
    this.zoom = 0;
  }
  clear(): void { this.held.clear(); this.pressed.clear(); this.keys.clear(); this.look.x = this.look.y = 0; }
}

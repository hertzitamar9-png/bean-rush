/** Keyboard input with held-state and edge-triggered (just pressed) queries. */

export type Action = 'forward' | 'back' | 'left' | 'right' | 'jump' | 'dive' | 'restart';

const BINDINGS: Readonly<Record<string, Action>> = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  Space: 'jump',
  ShiftLeft: 'dive',
  ShiftRight: 'dive',
  KeyR: 'restart',
};

export class Input {
  private readonly held = new Set<Action>();
  private readonly pressed = new Set<Action>();

  constructor() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.code === 'Space' || event.code.startsWith('Arrow')) {
      event.preventDefault();
    }
    if (event.repeat) return;
    const action = BINDINGS[event.code];
    if (!action) return;
    this.held.add(action);
    this.pressed.add(action);
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    const action = BINDINGS[event.code];
    if (action) this.held.delete(action);
  };

  private readonly onBlur = (): void => {
    this.held.clear();
  };

  isHeld(action: Action): boolean {
    return this.held.has(action);
  }

  /** True only on the first frame after the key went down. */
  wasPressed(action: Action): boolean {
    return this.pressed.has(action);
  }

  /** Normalised movement input: x = strafe, z = forward. */
  get move(): { x: number; z: number } {
    const x = (this.isHeld('right') ? 1 : 0) - (this.isHeld('left') ? 1 : 0);
    const z = (this.isHeld('forward') ? 1 : 0) - (this.isHeld('back') ? 1 : 0);
    const length = Math.hypot(x, z);
    return length > 0 ? { x: x / length, z: z / length } : { x: 0, z: 0 };
  }

  /** Clear edge-triggered state. Call once at the end of each fixed step. */
  endFrame(): void {
    this.pressed.clear();
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }
}

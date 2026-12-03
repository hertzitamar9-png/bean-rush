/** Simulation and gameplay tuning constants. */

/** Fixed simulation rate. Physics always runs at this rate regardless of display FPS. */
export const TICK_RATE = 60;
export const FIXED_DT = 1 / TICK_RATE;
/** Largest frame delta we ever feed into the accumulator (prevents tab-switch explosions). */
export const MAX_FRAME_DT = 0.1;
/** Maximum number of fixed steps simulated in a single rendered frame. */
export const MAX_STEPS_PER_FRAME = 5;

export const GRAVITY_Y = -26;

export const BEAN = {
  /** Collider radius. */
  radius: 0.42,
  /** Half height of the capsule's cylindrical section. */
  halfHeight: 0.36,
  /** Horizontal top speed under player control. */
  moveSpeed: 10.5,
  /** Acceleration while grounded. */
  groundAccel: 75,
  /** Acceleration while airborne. */
  airAccel: 32,
  /** Upward velocity applied on jump. */
  jumpSpeed: 12.5,
  /** Maximum downward speed. */
  maxFallSpeed: 36,
  /** Impulse applied when diving. */
  diveImpulse: 8,
  /** Cooldown between dives, in seconds. */
  diveCooldown: 0.7,
  /** Depth below which the bean is considered fallen. */
  respawnDepth: -14,
} as const;

/** How long a player may still jump after leaving a ledge. */
export const COYOTE_TIME = 0.1;
/** How early a jump press is remembered before landing. */
export const JUMP_BUFFER = 0.12;

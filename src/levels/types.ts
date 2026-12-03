/** Plain-data description of a course. Levels are data, not code. */

export type Vec3 = [number, number, number];

export type PlatformKind = 'start' | 'normal' | 'checkpoint' | 'finish';

export interface PlatformDef {
  /** Centre of the box. */
  position: Vec3;
  /** Full size (width, height, depth). */
  size: Vec3;
  color?: string;
  rotationY?: number;
  kind?: PlatformKind;
}

export interface SpinnerDef {
  /** Centre of the rotating bar. */
  position: Vec3;
  /** Full length of the bar. */
  length: number;
  /** Angular speed in radians per second (negative spins the other way). */
  speed: number;
  color?: string;
}

export interface FinishDef {
  position: Vec3;
  radius: number;
}

export interface LevelDef {
  id: string;
  name: string;
  spawn: Vec3;
  /** Anything below this Y is a fall. */
  killY: number;
  platforms: PlatformDef[];
  spinners: SpinnerDef[];
  /** Respawn points in order. */
  checkpoints: Vec3[];
  finish: FinishDef;
}

import type { LevelDef, PlatformDef } from './types';

/** Conservative horizontal distance a bean can clear with a running jump. */
const MAX_JUMP_GAP = 8;

function gapBetween(a: PlatformDef, b: PlatformDef): number {
  const ax0 = a.position[0] - a.size[0] / 2;
  const ax1 = a.position[0] + a.size[0] / 2;
  const az0 = a.position[2] - a.size[2] / 2;
  const az1 = a.position[2] + a.size[2] / 2;
  const bx0 = b.position[0] - b.size[0] / 2;
  const bx1 = b.position[0] + b.size[0] / 2;
  const bz0 = b.position[2] - b.size[2] / 2;
  const bz1 = b.position[2] + b.size[2] / 2;

  const dx = Math.max(0, Math.max(ax0, bx0) - Math.min(ax1, bx1));
  const dz = Math.max(0, Math.max(az0, bz0) - Math.min(az1, bz1));
  return Math.hypot(dx, dz);
}

function isAbovePlatform(platforms: PlatformDef[], x: number, z: number, y: number): boolean {
  return platforms.some((p) => {
    const halfX = p.size[0] / 2;
    const halfZ = p.size[2] / 2;
    const top = p.position[1] + p.size[1] / 2;
    return Math.abs(x - p.position[0]) <= halfX && Math.abs(z - p.position[2]) <= halfZ && y > top;
  });
}

/** Returns human-readable problems with a level, or an empty array when it is sound. */
export function validateLevel(level: LevelDef): string[] {
  const errors: string[] = [];

  if (level.platforms.length === 0) {
    errors.push('Level has no platforms.');
    return errors;
  }

  const [spawnX, spawnY, spawnZ] = level.spawn;
  if (!isAbovePlatform(level.platforms, spawnX, spawnZ, spawnY)) {
    errors.push('Spawn point is not above a platform.');
  }

  for (const platform of level.platforms) {
    const bottom = platform.position[1] - platform.size[1] / 2;
    if (bottom <= level.killY) {
      errors.push(`Platform at z=${platform.position[2]} touches the kill plane.`);
    }
  }

  for (const checkpoint of level.checkpoints) {
    if (!isAbovePlatform(level.platforms, checkpoint[0], checkpoint[2], checkpoint[1])) {
      errors.push(`Checkpoint at z=${checkpoint[2]} is not above a platform.`);
    }
  }

  const [finishX, finishY, finishZ] = level.finish.position;
  if (!isAbovePlatform(level.platforms, finishX, finishZ, finishY)) {
    errors.push('Finish is not above a platform.');
  }

  // Walk the course from the start and make sure every hop is jumpable.
  const ordered = [...level.platforms].sort((a, b) => b.position[2] - a.position[2]);
  for (let i = 0; i < ordered.length - 1; i++) {
    const current = ordered[i];
    const next = ordered[i + 1];
    if (!current || !next) continue;
    const gap = gapBetween(current, next);
    if (gap > MAX_JUMP_GAP) {
      errors.push(`Gap of ${gap.toFixed(1)}m between platforms at z=${current.position[2]} and z=${next.position[2]}.`);
    }
  }

  return errors;
}

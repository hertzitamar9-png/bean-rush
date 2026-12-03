import { describe, expect, it } from 'vitest';
import { firstCourse } from './firstCourse';
import type { LevelDef } from './types';
import { validateLevel } from './validateLevel';

describe('validateLevel', () => {
  it('accepts the first course', () => {
    expect(validateLevel(firstCourse)).toEqual([]);
  });

  it('rejects a spawn in mid-air', () => {
    const broken: LevelDef = { ...firstCourse, spawn: [50, 2, 50] };
    expect(validateLevel(broken)).toContainEqual(expect.stringContaining('Spawn'));
  });

  it('rejects an impossible gap', () => {
    const broken: LevelDef = {
      ...firstCourse,
      platforms: [
        { position: [0, 0, 20], size: [10, 1, 10], kind: 'start' },
        { position: [0, 0, -20], size: [10, 1, 10], kind: 'finish' },
      ],
      checkpoints: [],
      spinners: [],
      spawn: [0, 2, 20],
      finish: { position: [0, 2, -20], radius: 3 },
    };
    expect(validateLevel(broken)).toContainEqual(expect.stringContaining('Gap'));
  });

  it('rejects a platform below the kill plane', () => {
    const broken: LevelDef = {
      ...firstCourse,
      killY: 5,
    };
    expect(validateLevel(broken)).toContainEqual(expect.stringContaining('kill plane'));
  });
});

import type { LevelDef } from './types';

/** The first playable course: "Wobbly Way". */
export const firstCourse: LevelDef = {
  id: 'wobbly-way',
  name: 'Wobbly Way',
  spawn: [0, 2, 13],
  killY: -12,
  platforms: [
    { position: [0, 0, 10], size: [16, 1, 14], kind: 'start' },
    { position: [0, 0, 0], size: [10, 1, 10] },
    { position: [0, 0, -11], size: [10, 1, 8], kind: 'checkpoint' },
    { position: [0, 0, -20], size: [3.5, 1, 10] },
    { position: [0, 0, -30], size: [10, 1, 10], kind: 'checkpoint' },
    { position: [0, 0, -42], size: [14, 1, 12], kind: 'finish' },
  ],
  spinners: [
    { position: [0, 1.6, 0], length: 12, speed: 1.6 },
    { position: [0, 1.6, -30], length: 12, speed: -2.2 },
  ],
  checkpoints: [
    [0, 1.3, -11],
    [0, 1.3, -30],
  ],
  finish: { position: [0, 2, -43], radius: 3 },
};

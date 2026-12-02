import type { Rhythm } from '../../../shared/types';
export function defaultRhythm(): Rhythm {
  return {
    bpm: 108,
    gates: [
      Array.from({ length: 16 }, (_, i) => i % 2 === 0),
      Array.from({ length: 16 }, (_, i) => i % 4 !== 3),
      Array.from({ length: 16 }, (_, i) => i % 4 === 0),
      Array.from({ length: 16 }, (_, i) => i % 2 === 1),
    ],
  };
}

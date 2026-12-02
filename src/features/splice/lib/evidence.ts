import type { Performance, PerformanceFrame } from '../../../shared/types';
import { gridHash } from '../../../shared/grid';
import type { SpliceEvidence, TakeFingerprint } from '../model/types';

export function textHash(text: string): string {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function takeFingerprint(take: Performance): TakeFingerprint {
  return {
    takeId: take.id,
    frameCount: take.frames.length,
    contentHash: textHash(JSON.stringify(take.frames)),
  };
}

function frameToEvidence(take: Performance, frameIndex: number): SpliceEvidence {
  const frame: PerformanceFrame = take.frames[frameIndex];
  const hash = gridHash(frame.input);
  return {
    takeId: take.id,
    frameIndex,
    generation: frame.generation,
    grid: [...frame.input],
    gridHash: hash,
    rule: structuredClone(frame.rule),
    voices: structuredClone(frame.voices),
    rhythm: structuredClone(frame.rhythm),
    outputHash: frame.outputHash,
  };
}

/** 锁定第一段最后的完整网格：取末帧输入（该帧本身已由 outputHash 校验）。 */
export function endEvidence(take: Performance): SpliceEvidence {
  return frameToEvidence(take, take.frames.length - 1);
}

/** 锁定第二段开始的输入：取首帧输入。 */
export function startEvidence(take: Performance): SpliceEvidence {
  return frameToEvidence(take, 0);
}

export function verifyEvidence(take: Performance, evidence: SpliceEvidence): boolean {
  const frame = take.frames[evidence.frameIndex];
  if (!frame || frame.generation !== evidence.generation) return false;
  if (gridHash(frame.input) !== evidence.gridHash) return false;
  if (frame.outputHash !== evidence.outputHash) return false;
  if (gridHash(evidence.grid) !== evidence.gridHash) return false;
  return true;
}

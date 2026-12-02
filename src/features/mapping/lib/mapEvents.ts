import type { CellEvent, Note, Voice } from '../../../shared/types';
import { regionAt } from '../../../shared/grid';
const scale = [0, 2, 4, 7, 9];
export function mapEvents(events: CellEvent[], voices: Voice[], size: number): Note[] {
  const counts = [0, 0, 0, 0];
  const notes: Note[] = [];
  for (const event of events) {
    const region = regionAt(event.x, event.y, size);
    const voice = voices[region];
    if (voice.muted || counts[region] >= 8) continue;
    counts[region]++;
    const rank = size - 1 - event.y;
    const midi = Math.min(108, voice.root + Math.floor(rank / scale.length) * 12 + scale[rank % scale.length]);
    notes.push({ index: event.index, region, kind: event.kind, instrument: voice[event.kind], midi,
      pan: event.x / (size - 1) * 2 - 1, gain: voice.gain * (event.kind === 'death' ? 0.55 : 1), duration: event.kind === 'birth' ? 0.24 : 0.12 });
  }
  return notes;
}

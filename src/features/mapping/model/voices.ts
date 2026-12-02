import type { Instrument, Voice } from '../../../shared/types';
export const instrumentNames: Record<Instrument, string> = {
  bell: '钟琴', pluck: '拨弦', bass: '低音', drum: '打击',
};
export const defaultVoices: Voice[] = [
  { name: '西北', birth: 'bell', death: 'pluck', root: 60, gain: 0.55, muted: false },
  { name: '东北', birth: 'pluck', death: 'bell', root: 65, gain: 0.55, muted: false },
  { name: '西南', birth: 'bass', death: 'drum', root: 36, gain: 0.5, muted: false },
  { name: '东南', birth: 'drum', death: 'bass', root: 48, gain: 0.4, muted: false },
];

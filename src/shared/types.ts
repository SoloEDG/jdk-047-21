export type Grid = number[];
export type Boundary = 'wrap' | 'wall';
export interface Rule { birth: number[]; survive: number[]; boundary: Boundary }
export type Instrument = 'bell' | 'pluck' | 'bass' | 'drum';
export type EventKind = 'birth' | 'death';
export interface CellEvent { index: number; x: number; y: number; kind: EventKind }
export interface Voice {
  name: string;
  birth: Instrument;
  death: Instrument;
  root: number;
  gain: number;
  muted: boolean;
}
export interface Rhythm { bpm: number; gates: boolean[][] }
export interface BandDocument {
  size: number;
  seed: Grid;
  rule: Rule;
  voices: Voice[];
  rhythm: Rhythm;
}
export interface Note {
  index: number;
  region: number;
  kind: EventKind;
  instrument: Instrument;
  midi: number;
  pan: number;
  gain: number;
  duration: number;
}
export interface PerformanceFrame {
  generation: number;
  input: Grid;
  rule: Rule;
  voices: Voice[];
  rhythm: Rhythm;
  outputHash: string;
}
export interface Performance {
  version: 1;
  id: string;
  name: string;
  created: string;
  size: number;
  frames: PerformanceFrame[];
}
export interface Evolution {
  grid: Grid;
  events: CellEvent[];
}

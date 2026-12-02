import { useRef, useState } from 'react';
import type { BandDocument, CellEvent, Grid, Note } from '../shared/types';
import { copyDocument } from '../shared/copy';
import { defaultRule } from '../features/rules';
import { makePattern } from '../features/grid';
import { defaultVoices } from '../features/mapping';
import { defaultRhythm } from '../features/rhythm';
function initialDocument(): BandDocument {
  return { size: 24, seed: makePattern('garden', 24), rule: structuredClone(defaultRule), voices: structuredClone(defaultVoices), rhythm: defaultRhythm() };
}
export function useBand() {
  const [document, setDocument] = useState(initialDocument);
  const [grid, setGrid] = useState<Grid>(() => [...document.seed]);
  const [generation, setGeneration] = useState(0);
  const [events, setEvents] = useState<CellEvent[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const current = useRef({ document, grid, generation });
  function updateDocument(next: BandDocument) {
    current.current.document = next;
    setDocument(next);
  }
  function updateGrid(next: Grid, nextGeneration = current.current.generation) {
    current.current.grid = next;
    current.current.generation = nextGeneration;
    setGrid(next);
    setGeneration(nextGeneration);
  }
  function restore(next: { document: BandDocument; grid: Grid; generation: number }) {
    updateDocument(copyDocument(next.document));
    updateGrid([...next.grid], next.generation);
    setEvents([]);
    setNotes([]);
  }
  return { document, grid, generation, events, notes, current, updateDocument, updateGrid, setEvents, setNotes, restore };
}

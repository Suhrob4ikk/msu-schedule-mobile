import { winterFigures, type FigureId } from './winterArt';

export type Snowman = { id: FigureId; x: number };
export const WINTER_STORAGE_KEY = 'winter_ws';
export const UNDO_MS = 5000;
export const DRAG_THRESHOLD = 6;

export function readSnowmen(raw: string | null): { items: Snowman[]; legacy: boolean } {
  const saved = JSON.parse(raw ?? 'null');
  const legacy = saved !== null && typeof saved === 'object' && 'figure' in saved && !Array.isArray(saved.items);
  const source: unknown[] = Array.isArray(saved?.items) ? saved.items : legacy ? [{ id: saved.figure, x: 0.06 }] : [];
  const items: Snowman[] = [];
  for (const value of source) {
    if (!value || typeof value !== 'object' || !('id' in value) || !('x' in value)) continue;
    const id = winterFigures.find(figure => figure.id === value.id)?.id;
    if (!id || typeof value.x !== 'number' || !Number.isFinite(value.x) || items.some(item => item.id === id)) continue;
    items.push({ id, x: Math.max(0, Math.min(1, value.x)) });
  }
  return { items, legacy };
}

export function snowmanX(x: number, width: number, figureWidth: number): number {
  return Math.max(0, Math.min(Math.max(0, width - figureWidth - 56) / width, x));
}

export function freeX(items: Snowman[], width: number, figureWidth: number): number {
  const last = snowmanX(1, width, figureWidth);
  const gap = 42 / width;
  const positions = items.map(item => snowmanX(item.x, width, figureWidth)).sort((a, b) => a - b);
  const preferred = [Math.min(0.04, last), 0, ...positions.map(x => x + gap), last];
  const distance = (x: number) => Math.min(...positions.map(other => Math.abs(other - x)));
  const free = preferred.find(x => x <= last && distance(x) >= gap - 0.000001);
  if (free !== undefined) return free;
  const midpoints = positions.slice(1).map((x, index) => (x + positions[index]) / 2);
  return [0, ...midpoints, last].reduce((best, x) => distance(x) > distance(best) ? x : best);
}

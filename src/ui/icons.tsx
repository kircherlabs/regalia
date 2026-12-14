import type { ReactNode } from 'react';
import type { Pawn } from '../game/rules.ts';

const figures: Record<Pawn, ReactNode> = {
  King: <><path d="M4 7l4.5 4L12 5l3.5 6L20 7l-2 10H6z"/><path d="M6 20h12M8 14h8"/></>,
  Knight: <><path d="M12 3c2 2 5 3 8 4v5c0 4-3 7-8 9-5-2-8-5-8-9V7c3-1 6-2 8-4z"/><path d="M12 6v12m-4-7h8"/></>,
  Assassin: <><path d="M5 10a7 7 0 0 1 14 0v3l-3 2v4H8v-4l-3-2z"/><path d="M8.5 11h1m5 0h1M11 16h2m-1-3v1"/></>,
  Archer: <><path d="M12 3l7 14-7-3-7 3zM12 12v9"/><path d="M9 19l3 2 3-2"/></>,
  Wizard: <><circle cx="12" cy="10" r="6"/><path d="M10 6c-1.2.6-2 1.7-2 3M6 20h12m-9-4-2 4m8-4 2 4M18 4h3m-1.5-1.5v3"/></>,
  Demon: <><path d="M8 9C2 9 2 5 3 3c1 3 2 4 5 4m8 2c6 0 6-4 5-6-1 3-2 4-5 4"/><path d="M12 5l5 4-1 7-4 4-4-4-1-7zM9 11l1 1m5-1-1 1m-3 4h2"/></>,
  Priestess: <><path d="M12 6c2-4 8-1 6 3 4 2 2 7-2 7-1 4-7 4-8 0-4 0-6-5-2-7-2-4 4-7 6-3z"/><path d="M15 11c0-3-6-3-6 1 0 3 5 4 6 1m-4-1h1"/></>,
  Jester: <><path d="M5 15c.3-4-.3-6-2-8 4-.6 7 1 8 5 0-5 2.2-7.5 6-8-.8 3-.8 5 .4 7 1.2-2 3-2.6 4.6-2-2 2-2.6 4-3 6zM6 18h12"/><circle cx="4.5" cy="16" r="1"/><circle cx="18.5" cy="16" r="1"/></>,
};

export function Glyph({ pawn }: { pawn: Pawn }) {
  return <g fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">{figures[pawn]}</g>;
}
export function PawnIcon({ pawn, size = 24 }: { pawn: Pawn; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><Glyph pawn={pawn}/></svg>;
}

export function PawnBadge({ pawn, size, className = '', label }: { pawn: Pawn; size?: number; className?: string; label?: string }) {
  return <span className={'pawn-badge ' + className} data-pawn={pawn} role={label ? 'img' : undefined} aria-label={label}>
    <PawnIcon pawn={pawn} size={size}/>
  </span>;
}

const ui = {
  crest: <><path d="M12 2l8 4v6c0 4-3 7-8 10-5-3-8-6-8-10V6z"/><path d="M7.5 9.5l2.4 2 2.1-3 2.1 3 2.4-2-1 5h-7z"/></>,
  crown: <><path d="M4 7l4.5 4L12 5l3.5 6L20 7l-2 10H6zM6 20h12"/></>,
  blade: <><path d="M4 4l15 15m-3 1 4-4M20 4L5 19m3 1-4-4M4 4v5m0-5h5m11 0v5m0-5h-5"/></>,
  lock: <><rect x="6" y="10" width="12" height="10" rx="2"/><path d="M9 10V7a3 3 0 0 1 6 0v3m-3 4v2"/></>,
  step: <><path d="M5 12h14m-5-5 5 5-5 5"/></>,
  down: <><path d="M12 4v16m-5-5 5 5 5-5"/></>,
  book: <><path d="M12 6C9 4 5 4 3 5v14c2-1 6-1 9 1 3-2 7-2 9-1V5c-2-1-6-1-9 1zm0 0v14"/></>,
  settings: <><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2" fill="var(--surface)"/><circle cx="15" cy="12" r="2" fill="var(--surface)"/><circle cx="10" cy="18" r="2" fill="var(--surface)"/></>,
  user: <><circle cx="12" cy="7" r="3"/><path d="M5 20v-2a7 7 0 0 1 14 0v2"/></>,
  pair: <><path d="M2 20v-2a5 5 0 0 1 10 0v2m2-6a5 5 0 0 1 8 4v2"/><circle cx="7" cy="7" r="3"/><path d="M15 4a3 3 0 1 1 0 6"/></>,
  online: <><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c4 5 4 13 0 18-4-5-4-13 0-18z"/></>,
  eye: <><path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.5"/></>,
  target: <><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/></>,
  time: <><circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/></>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  flag: <><path d="M5 21V4m0 1c7-4 7 4 14 0v10c-7 4-7-4-14 0"/></>,
  spark: <path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z"/>,
};
export type IconName = keyof typeof ui;
export function Icon({ name, size = 19 }: { name: IconName; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ui[name]}</svg>;
}


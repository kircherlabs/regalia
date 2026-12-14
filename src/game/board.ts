export const LIONS = ['l0', 'l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'l7'] as const;
export const REGALIA = 'regalia';

export const ADJACENCY = {
  l0: ['north', 'nwGate', 'nwCourt'],
  l1: ['north', 'neGate', 'neCourt'],
  l2: ['neCourt', 'eCourt'],
  l3: ['eCourt', 'eGate', 'seCourt'],
  l4: ['seCourt', 'south'],
  l5: ['south', 'swCourt'],
  l6: ['swCourt', 'wGate', 'wCourt'],
  l7: ['wCourt', 'nwCourt'],
  north: ['l0', 'l1', 'nwGate', 'neGate', 'northBridge'],
  nwGate: ['l0', 'north', 'nwCourt', 'northBridge'],
  neGate: ['l1', 'north', 'neCourt', 'northBridge'],
  nwCourt: ['l0', 'l7', 'nwGate', 'northBridge', 'wCourt', 'innerNW', 'westBridge'],
  neCourt: ['l1', 'l2', 'neGate', 'northBridge', 'eCourt', 'innerNE', 'eastBridge'],
  wCourt: ['l6', 'l7', 'nwCourt', 'wGate', 'innerNW', 'westBridge'],
  eCourt: ['l2', 'l3', 'neCourt', 'eGate', 'innerNE', 'eastBridge'],
  wGate: ['l6', 'wCourt', 'swCourt', 'westBridge'],
  eGate: ['l3', 'eCourt', 'seCourt', 'eastBridge'],
  swCourt: ['l5', 'l6', 'wGate', 'south', 'westBridge', 'innerS'],
  seCourt: ['l3', 'l4', 'eGate', 'south', 'eastBridge', 'innerS'],
  south: ['l4', 'l5', 'swCourt', 'seCourt', 'westBridge', 'eastBridge', 'innerS'],
  northBridge: ['north', 'nwGate', 'neGate', 'nwCourt', 'neCourt', 'innerNW', 'innerN', 'innerNE'],
  westBridge: ['nwCourt', 'wCourt', 'wGate', 'swCourt', 'south', 'innerNW', 'innerSW', 'innerS'],
  eastBridge: ['neCourt', 'eCourt', 'eGate', 'seCourt', 'south', 'innerNE', 'innerSE', 'innerS'],
  innerNW: ['northBridge', 'nwCourt', 'wCourt', 'westBridge', 'innerN', 'innerSW', 'regalia'],
  innerN: ['northBridge', 'innerNW', 'innerNE', 'regalia'],
  innerNE: ['northBridge', 'neCourt', 'eCourt', 'eastBridge', 'innerN', 'innerSE', 'regalia'],
  innerSW: ['westBridge', 'innerNW', 'innerS', 'regalia'],
  innerSE: ['eastBridge', 'innerNE', 'innerS', 'regalia'],
  innerS: ['innerSW', 'innerSE', 'swCourt', 'seCourt', 'south', 'westBridge', 'eastBridge', 'regalia'],
  regalia: ['innerNW', 'innerN', 'innerNE', 'innerSW', 'innerSE', 'innerS'],
} as const;

export type Space = keyof typeof ADJACENCY;
export const SPACES = Object.keys(ADJACENCY) as Space[];
export const adjacent = (space: Space): readonly Space[] => ADJACENCY[space];
export const isLion = (space: Space): boolean => (LIONS as readonly Space[]).includes(space);

// Each florette's incident spaces form a clique in ADJACENCY.
export const FLORETTES = [
  ['nwCourt', 'wCourt', 'westBridge', 'innerNW'],
  ['neCourt', 'eCourt', 'eastBridge', 'innerNE'],
  ['swCourt', 'south', 'westBridge', 'innerS'],
  ['seCourt', 'south', 'eastBridge', 'innerS'],
] as const satisfies readonly (readonly Space[])[];



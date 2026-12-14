import { setup } from '../game/rules.ts';
import type { Game, Move, Pawn, Positions } from '../game/rules.ts';

export const lessons = [
  { title: 'Move a shared pawn', hint: 'Select the Wizard or its tile, then choose a highlighted space. Watch the tile cycle to the end.', goal: (move: Move) => move.pawn === 'Wizard' && !move.capture },
  { title: 'Capture a pawn', hint: 'Select the Wizard in a capture position and tap the Priestess’s burgundy halo.', goal: (move: Move) => move.capture === 'Priestess' && move.pawn === 'Wizard' },
  { title: 'Use a Neutral Tile', hint: 'The arrow tile borrows the Wizard below it. Choose the Neutral Tile and move the Wizard.', goal: (move: Move) => move.tile === 'Priestess' && move.pawn === 'Wizard' },
  { title: 'Claim the Regalia', hint: 'Use the Wizard’s gold-capable tile, then choose the central Regalia. The Wizard is your Chosen Pawn.', goal: (move: Move) => move.to === 'regalia' },
];

export function makeLesson(step: number): Game {
  const game = setup();
  const positions: Positions = {
    Wizard: step === 0 ? 'l0' : 'innerNW', Priestess: step === 1 ? 'innerN' : step === 2 ? null : 'l1',
    Archer: 'l2', Demon: 'l3', Knight: 'l4', Assassin: 'l5', Jester: 'l6', King: 'l7',
  };
  const order: Pawn[] = step === 2 ? ['King', 'Priestess', 'Wizard', 'Archer', 'Knight', 'Demon', 'Jester', 'Assassin']
    : ['Wizard', 'Priestess', 'King', 'Archer', 'Knight', 'Demon', 'Jester', 'Assassin'];
  return {
    seats: [{ chosen: 'Wizard', hand: ['Wizard', 'King', 'Demon'] }, { chosen: 'Knight', hand: ['Knight', 'Jester', 'Archer'] }],
    board: {
      ...game.board, positions, phase: 'playing', closed: step === 0 ? [] : ['l0', ...(step === 2 ? ['l1'] as const : [])],
      queue: order.map(id => ({ id, neutral: step === 2 && id === 'Priestess' })), captured: step === 2 ? ['Priestess'] : [],
    },
  };
}


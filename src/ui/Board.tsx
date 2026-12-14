import type { KeyboardEvent } from 'react';
import { isLion, REGALIA } from '../game/board.ts';
import type { Space } from '../game/board.ts';
import { occupants, PAWNS } from '../game/rules.ts';
import type { Move, Pawn, Public } from '../game/rules.ts';
import { Glyph } from './icons.tsx';
import { JUNCTIONS, OUTLINE, PANELS } from './geometry.ts';

type Props = {
  board: Public; selected?: Pawn | null; playable?: Set<Pawn>; marked?: Move[];
  invalid?: Space | null; onSpace?: (space: Space) => void; onClear?: () => void;
};
const labels = Object.keys(PANELS) as Space[];

export function Board({ board, selected, playable, marked = [], invalid, onSpace, onClear }: Props) {
  const occupied = occupants(board);
  const marks = new Map(marked.map(move => [move.to, move]));
  const last = board.history.at(-1);
  function keyAction(event: KeyboardEvent<SVGGElement>, space: Space) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSpace?.(space);
    }
  }
  return <svg className="game-board" viewBox="-101 -77 1462 1377" role="group" aria-label="Enthrone game board" onClick={onClear}>
    <defs>
      <radialGradient id="table-light"><stop offset="0" stopColor="#4d5561" stopOpacity=".42"/><stop offset="1" stopColor="#25303d" stopOpacity="0"/></radialGradient>
      <linearGradient id="token-fill" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#fff7e3"/><stop offset="1" stopColor="#d9c6a0"/></linearGradient>
      <pattern id="table-grid" width="35" height="35" patternUnits="userSpaceOnUse"><path d="M35 0H0v35" stroke="#dac9a5" opacity=".11" fill="none" strokeWidth="1.2"/></pattern>
      <pattern id="closed-pattern" width="16" height="16" patternTransform="rotate(42)" patternUnits="userSpaceOnUse"><path d="M0 0v16" stroke="#e6c6a4" opacity=".17" strokeWidth="5"/></pattern>
    </defs>
    <path d="M-101-77h1462v1377H-101z" fill="url(#table-grid)" opacity=".5"/>
    <ellipse cx="630" cy="618" rx="735" ry="655" fill="url(#table-light)"/>
    <g className="board-decoration" fill="none" pointerEvents="none">
      <circle cx="630" cy="611" r="661"/><circle cx="630" cy="611" r="640" strokeDasharray="2 14"/>
      <path d="M-56 28V-43H15m1230 0h71v71M-56 1194v71h71m1230 0h71v-71"/>
      <path d="m630-53 14 14-14 14-14-14zm0 1286 14 14-14 14-14-14zM-69 611l14-14 14 14-14 14zm1370 0 14-14 14 14-14 14z" fill="currentColor"/>
    </g>
    <polygon className="board-rim shade" points={OUTLINE} transform="translate(0 12)"/>
    <polygon className="board-rim" points={OUTLINE}/>
    {labels.map(space => {
      const style = PANELS[space];
      const [x, y] = style.at;
      const pawn = occupied[space];
      const mark = marks.get(space);
      const closed = board.closed.includes(space);
      const active = mark || (pawn && playable?.has(pawn));
      const label = pawn ? pawn + ' on ' + style.label : style.label;
      const description = closed ? ' · closed' : mark ? mark.capture ? ' · legal capture' : ' · legal destination' : active ? ' · available' : '';
      return <g key={space} role={onSpace ? 'button' : undefined} tabIndex={onSpace ? 0 : undefined} aria-label={label + description}
        className={'board-space' + (onSpace ? ' interactive' : '')} data-space={space}
        onClick={event => { event.stopPropagation(); onSpace?.(space); }} onKeyDown={event => keyAction(event, space)}>
        <polygon className={'floor ' + style.color + (closed ? ' closed' : '') + (last?.to === space ? ' last' : '') + (invalid === space ? ' invalid' : '')} points={style.points}/>
        {closed && <polygon points={style.points} fill="url(#closed-pattern)" pointerEvents="none"/>}
        {isLion(space) && (!pawn || closed) && <g className="lion-mark" transform={'translate('+x+' '+y+')'}>
          {closed ? <path d="m-13-13 26 26m0-26-26 26"/> : <path d="M-20-12L-8-8l8-14 8 14 12-4-5 26L0 24l-15-10z"/>}
        </g>}
        {space === REGALIA && <g className="regalia-crest" transform={'translate('+(x-43)+' '+(y-41)+') scale(3.6)'}>
          <Glyph pawn="King"/>
        </g>}
        {mark && <g className={'destination ' + (mark.capture ? 'capture' : space === REGALIA ? 'claim' : 'quiet')} transform={'translate('+x+' '+y+')'}>
          <circle r={mark.capture ? 69 : space === REGALIA ? 73 : 32} className="destination-halo"/>
          {!mark.capture && space !== REGALIA && <circle r="9" className="destination-core"/>}
        </g>}
      </g>;
    })}
    {JUNCTIONS.map(([x, y]) => <g key={x+y} className="florette" transform={'translate('+x+' '+y+')'} pointerEvents="none">
      <path d="M0-22c8 0 12 5 12 10 5 0 10 4 10 12s-5 12-10 12c0 5-4 10-12 10s-12-5-12-10C-17 12-22 8-22 0s5-12 10-12c0-5 4-10 12-10z"/><circle r="4"/>
    </g>)}
    {last?.capture && <g pointerEvents="none" className="capture-shadow" key={'captured-' + last.number}
      transform={'translate('+PANELS[last.to].at.join(' ')+')'}><circle r="55"/><g transform="translate(-31 -31) scale(2.6)"><Glyph pawn={last.capture}/></g></g>}
    {PAWNS.map(pawn => {
      const space = board.positions[pawn];
      if (!space) return null;
      const [x, y] = PANELS[space].at;
      const state = selected === pawn ? ' selected' : playable && !playable.has(pawn) ? ' subdued' : playable ? ' available' : '';
      return <g key={pawn} className={'board-token' + state} pointerEvents="none" style={{ transform: 'translate('+x+'px,'+y+'px)' }}>
        {selected === pawn && <circle r="68" className="selection-halo"/>}
        <circle className="token-shadow" cy="5" r="53"/>
        <circle className="token-disc" r="53"/>
        <circle className="token-inset" r="44"/>
        <g transform="translate(-31 -31) scale(2.58)"><Glyph pawn={pawn}/></g>
        {marks.get(space)?.capture && <circle r="62" className="target-ring"/>}
      </g>;
    })}
  </svg>;
}


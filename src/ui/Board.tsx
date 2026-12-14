import type { KeyboardEvent } from 'react';
import { isLion, REGALIA } from '../game/board.ts';
import type { Space } from '../game/board.ts';
import { occupants, PAWNS } from '../game/rules.ts';
import type { Move, Pawn, Public } from '../game/rules.ts';
import { Glyph } from './icons.tsx';
import { JUNCTIONS, OUTLINE, PANELS } from './geometry.ts';

type Props = {
  board: Public; selected?: Pawn | null; playable?: Set<Pawn>; marked?: Move[];
  preview?: boolean; intent?: Space | null;
  tracking?: { chosen: Pawn; quarry: readonly Pawn[] };
  invalid?: Space | null; onSpace?: (space: Space) => void; onClear?: () => void;
};
const labels = Object.keys(PANELS) as Space[];

export function Board({ board, selected, playable, marked = [], preview, intent, tracking, invalid, onSpace, onClear }: Props) {
  const occupied = occupants(board);
  const marks = new Map(marked.map(move => [move.to, move]));
  const last = board.history.at(-1);
  const tracked = (pawn: Pawn) => tracking?.chosen === pawn ? 'chosen' : tracking?.quarry.includes(pawn) ? 'quarry' : null;
  function keyAction(event: KeyboardEvent<SVGGElement>, space: Space) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSpace?.(space);
    }
  }
  return <svg id="regalia-board" className="game-board" viewBox="-67 -59 1394 1341" role="group" aria-label="Regalia game board" onClick={onClear}>
    <defs>
      <pattern id="closed-pattern" width="24" height="24" patternTransform="rotate(42)" patternUnits="userSpaceOnUse"><path d="M0 0v24" stroke="#d5c6b7" opacity=".14" strokeWidth="4"/></pattern>
      {labels.map(space => <mask key={space} id={'inset-' + space} maskUnits="userSpaceOnUse" x="-67" y="-59" width="1394" height="1341">
        <polygon points={PANELS[space].points} fill="white" stroke="black" strokeWidth="12" strokeLinejoin="round"/>
      </mask>)}
    </defs>
    <polygon className="board-rim shade" points={OUTLINE} transform="translate(0 8)"/>
    <polygon className="board-rim" points={OUTLINE}/>
    {labels.map(space => {
      const style = PANELS[space];
      const [x, y] = style.at;
      const pawn = occupied[space];
      const mark = marks.get(space);
      const closed = board.closed.includes(space);
      const active = mark || (pawn && playable?.has(pawn));
      const role = pawn && tracked(pawn);
      const label = pawn ? pawn + ' on ' + style.label + (role === 'chosen' ? ' · your Chosen Pawn' : role === 'quarry' ? ' · your Quarry' : '') : style.label;
      const description = closed ? ' · closed' : mark ? (mark.capture ? ' · legal capture' : ' · legal destination')
        + (preview ? ' after choosing a tile' : '') : active ? ' · available' : '';
      const kind = mark?.capture ? 'capture' : space === REGALIA ? 'claim' : 'quiet';
      const mask = 'url(#inset-' + space + ')';
      return <g key={space} role={onSpace ? 'button' : undefined} tabIndex={onSpace ? 0 : undefined} aria-label={label + description}
        className={'board-space' + (onSpace ? ' interactive' : '')} data-space={space}
        onClick={event => { event.stopPropagation(); onSpace?.(space); }} onKeyDown={event => keyAction(event, space)}>
        <polygon className={'floor ' + style.color + (closed ? ' closed' : '')} points={style.points}/>
        {closed && <polygon points={style.points} fill="url(#closed-pattern)" pointerEvents="none"/>}
        {!mark && <polygon className={'space-outline' + (last?.to === space ? ' last' : '') + (invalid === space ? ' invalid' : '')}
          points={style.points} mask={mask} pointerEvents="none"/>}
        {isLion(space) && (!pawn || closed) && <g className="lion-mark" transform={'translate('+x+' '+y+')'}>
          {closed ? <path d="m-13-13 26 26m0-26-26 26"/> : <path d="M-20-12L-8-8l8-14 8 14 12-4-5 26L0 24l-15-10z"/>}
        </g>}
        {mark && <g className={'destination ' + kind + (preview ? ' preview' : '') + (intent === space ? ' intended' : '')}>
          <polygon className="destination-field" points={style.points} mask={mask}/>
          {kind === 'quiet' && <circle cx={x} cy={y} r="12" className="destination-core"/>}
          {kind !== 'capture' && <circle cx={x} cy={y} r={kind === 'claim' ? 62 : 23} className="destination-state"/>}
        </g>}
        {space === REGALIA && <g className="regalia-crest" transform={'translate('+(x-43)+' '+(y-41)+') scale(3.6)'}>
          <Glyph pawn="King"/>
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
      const role = tracked(pawn);
      return <g key={pawn} className={'board-token' + state} data-pawn={pawn} pointerEvents="none" style={{ transform: 'translate('+x+'px,'+y+'px)' }}>
        {role && <circle r="78" className={'identity-ring ' + role}/>}
        {selected === pawn && <circle r="68" className="selection-halo"/>}
        <circle className="token-shadow" cy="5" r="53"/>
        <circle className="token-disc" r="53"/>
        <circle className="token-inset" r="45"/>
        <g transform="translate(-31 -31) scale(2.58)"><Glyph pawn={pawn}/></g>
        {marks.get(space)?.capture && <circle r="62" className={'target-ring' + (preview ? ' preview' : '')}/>}
      </g>;
    })}
  </svg>;
}



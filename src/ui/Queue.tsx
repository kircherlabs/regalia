import { useLayoutEffect, useRef } from 'react';
import { permissions, resolves } from '../game/rules.ts';
import type { Pawn, Public } from '../game/rules.ts';
import { Icon, PawnBadge } from './icons.tsx';

type Props = {
  board: Public; active?: Set<Pawn>; choices: Set<Pawn>; selected?: Pawn | null;
  pendingPawn?: Pawn | null; previewPawn?: Pawn | null; onTile?: (tile: Pawn) => void;
};
export function Queue({ board, active, choices, selected, pendingPawn, previewPawn, onTile }: Props) {
  const refs = useRef(new Map<Pawn, HTMLButtonElement>());
  const previous = useRef(new Map<Pawn, { rect: DOMRect; neutral: boolean; index: number }>());
  useLayoutEffect(() => {
    const current = new Map<Pawn, { rect: DOMRect; neutral: boolean; index: number }>();
    const animate = !matchMedia('(prefers-reduced-motion: reduce)').matches && document.documentElement.dataset.motion !== 'off';
    for (const [index, tile] of board.queue.entries()) {
      const node = refs.current.get(tile.id);
      if (!node) continue;
      const rect = node.getBoundingClientRect();
      current.set(tile.id, { rect, neutral: tile.neutral, index });
      const last = previous.current.get(tile.id);
      if (!last || !animate) continue;
      const dx = last.rect.x - rect.x;
      const dy = last.rect.y - rect.y;
      if (last.index !== index && (dx || dy)) node.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)', zIndex: 2 }, { transform: 'translate(0,0)' }], { duration: 310, easing: 'cubic-bezier(.22,.74,.24,1)' });
      if (tile.neutral && !last.neutral) node.querySelector('.tile-icon')?.animate([{ transform: 'rotateY(-90deg)', opacity: 0.2 }, { transform: 'rotateY(0)', opacity: 1 }], { duration: 260, easing: 'ease-out' });
    }
    previous.current = current;
  }, [board.queue]);
  const eligible = board.queue.filter(tile => choices.has(tile.id));
  const hasNeutral = eligible.some(tile => tile.neutral);
  const hasPawn = eligible.some(tile => !tile.neutral);
  const prompt = pendingPawn && eligible.length > 0 && (hasPawn && hasNeutral
    ? 'Use the ' + pendingPawn + ' tile or a highlighted Neutral Tile for this move.'
    : hasNeutral ? 'Use a highlighted Neutral Tile for this move.' : 'Use the ' + pendingPawn + ' tile for this move.');
  return <section className="card queue-card" aria-label="Action queue">
    <div className="panel-heading"><h2>Action queue</h2>{choices.size > 0 && <span className="queue-prompt"><Icon name="spark" size={13}/>Choose a tile</span>}</div>
    <div aria-live="polite">{prompt && <p className="queue-instruction" id="queue-instruction">{prompt}</p>}</div>
    <div className="queue-tiles">
      {board.queue.map((tile, index) => {
        const flags = permissions(index);
        const pawn = resolves(board.queue, index);
        const capability = !flags.move ? 'Locked' : flags.capture ? 'Move, capture, or claim' : flags.regalia ? 'Move or claim' : 'Move only';
        const name = tile.neutral ? 'Neutral → ' + (pawn || 'No pawn') : tile.id;
        const status = [!flags.move ? 'locked' : flags.capture ? 'capture-tile' : flags.regalia ? 'claim-tile' : 'move-tile',
          active && !active.has(tile.id) ? 'inactive' : '', choices.has(tile.id) ? 'is-choice' : '',
          selected === tile.id ? 'is-selected' : '', previewPawn && previewPawn === pawn ? 'is-preview' : ''].join(' ');
        return <button className={'queue-tile ' + status} type="button" key={tile.id}
          ref={node => { if (node) refs.current.set(tile.id, node); else refs.current.delete(tile.id); }}
          onClick={() => onTile?.(tile.id)} aria-disabled={!onTile || (active ? !active.has(tile.id) : false)}
          aria-describedby={prompt && choices.has(tile.id) ? 'queue-instruction' : undefined}
          aria-pressed={selected === tile.id} aria-label={(index + 1) + '. ' + name + '. ' + capability} data-tile={tile.id}>
          <span className="tile-index">{index + 1}</span>
          <span className="tile-icon">
            {pawn ? <PawnBadge pawn={pawn} size={22}/> : <Icon name="down" size={18}/>}
            {tile.neutral && pawn && <span className="tile-neutral"><Icon name="down" size={11}/></span>}
          </span>
          <span className="tile-name">{pawn ?? 'Unlinked'}{tile.neutral && <small>Neutral</small>}</span>
          <span className="tile-cap" aria-hidden="true">
            {flags.capture && <span className="capability capture-cap"><Icon name="blade" size={13}/>Capture</span>}
            {flags.regalia && <span className="capability regalia-cap"><Icon name="crown" size={13}/>Regalia</span>}
            {flags.move && !flags.regalia && <span className="capability move-cap"><Icon name="step" size={13}/>Move</span>}
            {!flags.move && <span className="capability locked-cap"><Icon name="lock" size={13}/>Locked</span>}
          </span>
        </button>;
      })}
    </div>
  </section>;
}


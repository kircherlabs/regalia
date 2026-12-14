import { useLayoutEffect, useRef } from 'react';
import { permissions, resolves } from '../game/rules.ts';
import type { Pawn, Public } from '../game/rules.ts';
import { Icon, PawnIcon } from './icons.tsx';

type Props = { board: Public; active?: Set<Pawn>; choices?: Set<Pawn>; selected?: Pawn | null; onTile?: (tile: Pawn) => void };
export function Queue({ board, active, choices, selected, onTile }: Props) {
  const refs = useRef(new Map<Pawn, HTMLButtonElement>());
  const previous = useRef(new Map<Pawn, { rect: DOMRect; neutral: boolean }>());
  useLayoutEffect(() => {
    const current = new Map<Pawn, { rect: DOMRect; neutral: boolean }>();
    const animate = !matchMedia('(prefers-reduced-motion: reduce)').matches && document.documentElement.dataset.motion !== 'off';
    for (const tile of board.queue) {
      const node = refs.current.get(tile.id);
      if (!node) continue;
      const rect = node.getBoundingClientRect();
      current.set(tile.id, { rect, neutral: tile.neutral });
      const last = previous.current.get(tile.id);
      if (!last || !animate) continue;
      const dx = last.rect.x - rect.x;
      const dy = last.rect.y - rect.y;
      if (dx || dy) node.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)', zIndex: 2 }, { transform: 'translate(0,0)' }], { duration: 310, easing: 'cubic-bezier(.22,.74,.24,1)' });
      if (tile.neutral && !last.neutral) node.querySelector('.tile-icon')?.animate([{ transform: 'rotateY(-90deg)', opacity: 0.2 }, { transform: 'rotateY(0)', opacity: 1 }], { duration: 260, easing: 'ease-out' });
    }
    previous.current = current;
  }, [board.queue]);
  return <section className="card queue-card" aria-label="Action queue">
    <div className="panel-heading"><h2>Action queue</h2><span className="panel-detail">USE A TILE TO MOVE</span></div>
    <div className="queue-tiles">
      {board.queue.map((tile, index) => {
        const flags = permissions(index);
        const pawn = resolves(board.queue, index);
        const capability = !flags.move ? 'Locked' : flags.capture ? 'Move, capture, or claim' : flags.regalia ? 'Move or claim' : 'Move only';
        const name = tile.neutral ? 'Neutral → ' + (pawn || 'No pawn') : tile.id;
        const status = [!flags.move ? 'locked' : flags.capture ? 'capture-tile' : flags.regalia ? 'claim-tile' : 'move-tile', active && !active.has(tile.id) ? 'inactive' : '', choices?.has(tile.id) ? 'is-choice' : '', selected === tile.id ? 'is-selected' : ''].join(' ');
        return <button className={'queue-tile ' + status} type="button" key={tile.id}
          ref={node => { if (node) refs.current.set(tile.id, node); else refs.current.delete(tile.id); }}
          onClick={() => onTile?.(tile.id)} aria-disabled={!onTile || (active ? !active.has(tile.id) : false)}
          aria-pressed={selected === tile.id} aria-label={(index + 1) + '. ' + name + '. ' + capability} data-tile={tile.id}>
          <span className="tile-index">{index + 1}</span>
          <span className="tile-icon">{tile.neutral ? <Icon name="down" size={18}/> : <PawnIcon pawn={tile.id} size={22}/>}</span>
          <span className="tile-name">{tile.neutral ? <>{pawn ?? 'Unlinked'} <small>Neutral</small></> : tile.id}</span>
          <span className="tile-cap">
            {!flags.move ? <Icon name="lock" size={15}/> : flags.capture ? <><Icon name="blade" size={13}/><Icon name="crown" size={13}/></> : flags.regalia ? <Icon name="crown" size={15}/> : <Icon name="step" size={15}/>}
          </span>
        </button>;
      })}
    </div>
    <div className="queue-legend"><span><Icon name="blade" size={14}/>Capture</span><span><Icon name="crown" size={14}/>Regalia</span><span><Icon name="lock" size={14}/>Locked</span></div>
  </section>;
}


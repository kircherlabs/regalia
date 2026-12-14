import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { PAWNS, QUARRY } from '../game/rules.ts';
import type { Pawn, Public, Private } from '../game/rules.ts';
import { Icon, PawnBadge } from './icons.tsx';
import { PANELS } from './geometry.ts';

export function Modal({ title, children, close }: { title: string; children: ReactNode; close?: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
    const node = dialog.current;
    return () => { if (node?.open) node.close(); };
  }, []);
  return <dialog ref={dialog} onCancel={event => { event.preventDefault(); close?.(); }} aria-label={title}
    onClick={event => { if (event.target === dialog.current) close?.(); }}>
    <div className="dialog-body">
      <div className="dialog-heading"><h2>{title}</h2>{close && <button className="icon-button" aria-label="Close dialog" onClick={close}><Icon name="close"/></button>}</div>
      {children}
    </div>
  </dialog>;
}

export function Dossier({ own, board, hidden, highlighted, onToggle, onHighlight }: {
  own: Private; board: Public; hidden: boolean; highlighted: boolean; onToggle: () => void; onHighlight: () => void;
}) {
  if (!own.chosen) return null;
  return <section className="card dossier">
    <div className="panel-heading dossier-heading"><h2>Your identity</h2><div className="dossier-actions">
      {!hidden && <button type="button" className="text-button quarry-toggle" aria-pressed={highlighted} aria-controls="regalia-board" onClick={onHighlight}>
        <Icon name="target" size={16}/>{highlighted ? 'Hide Quarry' : 'Show Quarry'}
      </button>}
      <button type="button" className="text-button" onClick={onToggle}><Icon name="eye" size={18}/>{hidden ? 'Reveal' : 'Conceal'}</button>
    </div></div>
    {hidden ? <div className="secret-blank"><Icon name="lock"/>Identity concealed</div> : <>
      <div className="identity"><PawnBadge pawn={own.chosen} size={34} className="identity-emblem"/><div><span className="kicker">CHOSEN PAWN</span><h3>{own.chosen}</h3></div></div>
      <span className="quarry-heading">Your Quarry</span>
      <PawnList pawns={QUARRY[own.chosen]} captured={board.captured}/>
      <span className="quarry-heading">Also in your hand</span>
      <PawnList pawns={own.hand.filter(pawn => pawn !== own.chosen)}/>
    </>}
  </section>;
}

function PawnList({ pawns, captured = [] }: { pawns: readonly Pawn[]; captured?: readonly Pawn[] }) {
  return <div className="quarry-list">{pawns.map(pawn => {
    const taken = captured.includes(pawn);
    return <span key={pawn} className={taken ? 'quarry captured' : 'quarry'}>
      <PawnBadge pawn={pawn} size={17}/><span>{pawn}</span>{taken && <span aria-label="Captured">✓</span>}
    </span>;
  })}</div>;
}

type IdentityProps = {
  hand: readonly Pawn[]; board: Public; preview: Pawn | null; pending: boolean;
  onPreview: (pawn: Pawn) => void; onChoose: (pawn: Pawn) => void;
};
export function IdentityCards({ hand, board, preview, pending, onPreview, onChoose }: IdentityProps) {
  return <section className="card identity-picker" aria-labelledby="identity-picker-title">
    <h2 id="identity-picker-title">Choose your pawn</h2>
    <p>Select a card to see its pawn on the board and its starting slot in the queue.</p>
    <div className="identity-options">{hand.map(pawn => {
      const rank = board.queue.findIndex(tile => tile.id === pawn) + 1;
      return <button className="identity-card" type="button" key={pawn} onClick={() => onPreview(pawn)}
        aria-pressed={preview === pawn} aria-label={'Preview ' + pawn + '. Slot ' + rank + '. Quarry: ' + QUARRY[pawn].join(', ')}>
        <PawnBadge pawn={pawn} size={32} className="identity-emblem"/>
        <strong>{pawn}</strong>
        <small>Slot {rank}</small>
        <span className="card-quarry-label">Quarry</span>
        <span className="card-quarry" aria-hidden="true">{QUARRY[pawn].map(target => <PawnBadge key={target} pawn={target} size={17}/>)}</span>
      </button>;
    })}</div>
    <button className="primary full identity-confirm" type="button" disabled={!preview || pending} onClick={() => { if (preview) onChoose(preview); }}>
      {preview ? 'Choose ' + preview : 'Confirm choice'}
    </button>
  </section>;
}

export function History({ board }: { board: Public }) {
  return board.history.length ? <ol className="move-history" reversed>
    {[...board.history].reverse().map(move => <li key={move.number}>
      <span className="history-number">{move.number}</span><PawnBadge pawn={move.pawn} size={22} className="history-pawn"/>
      <span><strong>{move.pawn}</strong> {move.capture ? 'captured ' + move.capture : 'moved to ' + PANELS[move.to].label}
        <small>Player {move.player + 1}{move.tile !== move.pawn ? ' · Neutral Tile' : ''}</small></span>
    </li>)}
  </ol> : <p className="secondary">Moves will appear here after the first turn.</p>;
}

export function Rules({ start }: { start: () => void }) {
  return <div className="rules-reference">
    <p>Choose a secret pawn from your three cards. Both players can move any shared pawn whose action tile is available.</p>
    <button className="primary" onClick={start}><Icon name="book"/>Play the tutorial</button>
    <h3>Take a turn</h3>
    <p>Use one of the first five Action Tiles and move its pawn one adjacent space. Your used tile goes to the bottom. Spaces that meet at a florette all touch one another. A Lion space closes permanently when a pawn moves out. An occupied Lion space can be captured.</p>
    <ul><li>Positions 1–2 can move, capture, or claim the Regalia.</li><li>Position 3 can move or claim the Regalia.</li><li>Positions 4–5 can move. Positions 6–8 are locked.</li></ul>
    <p>A Neutral Tile uses the next face-up pawn below it, skipping other Neutral Tiles. Its own queue position determines its powers.</p>
    <h3>Win the game</h3>
    <ul><li>Move your Chosen Pawn onto the Regalia using a claim-capable tile.</li><li>Capture your opponent’s Chosen Pawn.</li><li>Have all three of your Quarry captured by either player.</li><li>Survive your opponent’s fourth capture if it didn’t win them the game.</li></ul>
    <h3>Quarry reference</h3>
    <dl className="reference-table">{PAWNS.map(pawn => <div key={pawn}><dt><PawnBadge pawn={pawn} size={18}/>{pawn}</dt><dd><PawnList pawns={QUARRY[pawn]}/></dd></div>)}</dl>
  </div>;
}


import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { PAWNS, QUARRY } from '../game/rules.ts';
import type { Pawn, Public, Private } from '../game/rules.ts';
import { Icon, PawnIcon } from './icons.tsx';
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

export function Dossier({ own, board, hidden, onToggle }: { own: Private; board: Public; hidden: boolean; onToggle: () => void }) {
  if (!own.chosen) return null;
  return <section className="card dossier">
    <div className="panel-heading"><h2>Your identity</h2><button type="button" className="text-button" onClick={onToggle}><Icon name="eye" size={18}/>{hidden ? 'Reveal' : 'Conceal'}</button></div>
    {hidden ? <div className="secret-blank"><Icon name="lock"/>Identity concealed</div> : <>
      <div className="identity"><span className="identity-emblem"><PawnIcon pawn={own.chosen} size={34}/></span><div><span className="kicker">CHOSEN PAWN</span><h3>{own.chosen}</h3></div></div>
      <span className="quarry-heading">Your Quarry</span>
      <div className="quarry-list">{QUARRY[own.chosen].map(pawn => <span key={pawn} className={board.captured.includes(pawn) ? 'quarry captured' : 'quarry'}><PawnIcon pawn={pawn} size={20}/>{pawn}{board.captured.includes(pawn) && ' ✓'}</span>)}</div>
      <p className="exclusion">Also in your hand · {own.hand.filter(pawn => pawn !== own.chosen).join(', ')}</p>
    </>}
  </section>;
}

export function IdentityCards({ hand, onChoose }: { hand: Pawn[]; onChoose: (pawn: Pawn) => void }) {
  return <div className="identity-options">{hand.map(pawn => <button className="identity-card" type="button" key={pawn} onClick={() => onChoose(pawn)}>
    <span className="identity-emblem"><PawnIcon pawn={pawn} size={39}/></span>
    <strong>{pawn}</strong>
    <span>{QUARRY[pawn].join(' · ')}</span>
  </button>)}</div>;
}

export function History({ board }: { board: Public }) {
  return board.history.length ? <ol className="move-history" reversed>
    {[...board.history].reverse().map(move => <li key={move.number}>
      <span className="history-number">{move.number}</span><span className="history-pawn"><PawnIcon pawn={move.pawn} size={22}/></span>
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
    <dl className="reference-table">{PAWNS.map(pawn => <div key={pawn}><dt><PawnIcon pawn={pawn} size={20}/>{pawn}</dt><dd>{QUARRY[pawn].join(' · ')}</dd></div>)}</dl>
  </div>;
}


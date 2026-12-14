import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { adjacent, REGALIA } from './game/board.ts';
import type { Space } from './game/board.ts';
import { explain, legal, occupants, permissions, QUARRY, resolves, setup } from './game/rules.ts';
import type { Pawn, Reason } from './game/rules.ts';
import { Board } from './ui/Board.tsx';
import { Icon } from './ui/icons.tsx';
import { Dossier, History, IdentityCards, Modal, Rules } from './ui/Panels.tsx';
import { Queue } from './ui/Queue.tsx';
import { Start } from './ui/Start.tsx';
import { lessons } from './ui/tutorial.ts';
import { useMatch } from './ui/useMatch.ts';
import { armAudio } from './ui/session.ts';

const labels = { home: 'Regalia', solo: 'Play computer', local: 'Local match', online: 'Online match', observe: 'Computer match', tutorial: 'Guided tutorial' };
const reasons: Record<Reason, string> = {
  regalia: 'The Regalia has been claimed.',
  identity: 'A Chosen Pawn was captured.',
  quarry: 'All three Quarry have been captured.',
  fourth: 'The fourth capture ended the match.',
  resign: 'A player resigned.',
  'double-quarry': 'Both players completed their Quarry on the same capture.',
  blocked: 'The next player has no legal actions.',
};
const homeCourt = (() => {
  let number = 14410;
  return setup(0, () => {
    number = (Math.imul(number, 1664525) + 1013904223) >>> 0;
    return number / 4294967296;
  }).board;
})();
const roomInput = (value: string) => value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, '').slice(0, 10);

export default function App() {
  const match = useMatch();
  const { mode, privateView, isTurn, handoff, pending, settings, dialog, setDialog, notice, setNotice } = match;
  const board = match.board ?? homeCourt;
  const [selected, setSelected] = useState<Pawn | null>(null);
  const [tile, setTile] = useState<Pawn | null>(null);
  const [intent, setIntent] = useState<Space | null>(null);
  const [identityPreview, setIdentityPreview] = useState<Pawn | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; space?: Space; tick: number } | null>(null);
  const [hidden, setHidden] = useState(false);
  const [showQuarry, setShowQuarry] = useState(false);
  const [room, setRoom] = useState(() => roomInput(new URLSearchParams(location.search).get('room') ?? ''));
  const [experienced, setExperienced] = useState(false);
  const [copied, setCopied] = useState(false);
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [mode, match.lesson]);

  const allowed = useMemo(() => isTurn ? legal(board, privateView?.chosen ?? null) : [], [board, privateView?.chosen, isTurn]);
  const playable = useMemo(() => new Set(allowed.map(move => move.pawn)), [allowed]);
  const usable = useMemo(() => new Set(allowed.map(move => move.tile)), [allowed]);
  const pawnMoves = allowed.filter(move => move.pawn === selected);
  const awaitingTile = !!selected && !tile && pawnMoves.length > 0;
  const choices = new Set(awaitingTile ? pawnMoves.filter(move => !intent || move.to === intent).map(move => move.tile) : []);
  const marked = tile ? pawnMoves.filter(move => move.tile === tile) : pawnMoves;
  const choosing = mode !== 'home' && mode !== 'observe' && handoff === null && board.phase === 'choosing' && privateView && !privateView.chosen ? privateView : null;
  const canInteract = mode !== 'home' && mode !== 'observe' && !choosing && handoff === null && !match.lessonDone && !board.result;
  const last = board.history.at(-1);
  const finished = board.result && mode !== 'tutorial';
  const playing = mode !== 'home';
  const tracked = showQuarry && !hidden && privateView?.chosen
    ? { chosen: privateView.chosen, quarry: QUARRY[privateView.chosen] } : undefined;

  useEffect(() => {
    setSelected(null); setTile(null); setIntent(null); setIdentityPreview(null); setFeedback(null);
  }, [mode, board.number, board.phase, handoff, match.snapshot?.round, match.lesson]);
  useEffect(() => { setHidden(false); setShowQuarry(false); }, [mode, handoff, match.snapshot?.round, privateView?.chosen]);
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 3200);
    return () => window.clearTimeout(timer);
  }, [feedback]);
  useEffect(() => {
    if (selected && !playable.has(selected)) { setSelected(null); setTile(null); setIntent(null); }
  }, [playable, selected]);

  function clear() { setSelected(null); setTile(null); setIntent(null); setFeedback(null); }
  function inform(text: string, space?: Space) { setFeedback({ text, space, tick: Date.now() }); }
  function onPawn(pawn: Pawn, space: Space) {
    if (pawn === selected) { clear(); return; }
    const options = [...new Set(allowed.filter(move => move.pawn === pawn).map(move => move.tile))];
    if (!options.length) {
      const ranks = board.queue.map((_, i) => i).filter(i => resolves(board.queue, i) === pawn);
      inform(!ranks.some(i => permissions(i).move) ? 'This pawn is currently locked.' : 'This pawn has no legal destinations.', space);
      return;
    }
    setFeedback(null);
    setSelected(pawn);
    setIntent(null);
    setTile(options.length === 1 ? options[0] : null);
  }
  function onTile(id: Pawn) {
    if (pending || !isTurn) { inform("Wait for your opponent's turn."); return; }
    const index = board.queue.findIndex(item => item.id === id);
    const pawn = resolves(board.queue, index);
    if (!permissions(index).move) { inform('This action tile is currently locked.', pawn ? board.positions[pawn] ?? undefined : undefined); return; }
    if (!pawn) { inform('This Neutral Tile has no pawn below it.'); return; }
    if (!usable.has(id)) { inform('This action tile has no legal destinations.', board.positions[pawn] ?? undefined); return; }
    if (id === tile) { clear(); return; }
    setFeedback(null);
    if (!pawnMoves.some(move => move.tile === id && move.to === intent)) setIntent(null);
    setSelected(pawn);
    setTile(id);
  }
  function onSpace(to: Space) {
    if (pending || !isTurn) { inform("Wait for your opponent's turn.", to); return; }
    const chosen = privateView?.chosen;
    if (!chosen) return;
    const pawn = occupants(board)[to];
    const move = tile && marked.find(candidate => candidate.to === to);
    if (move) { clear(); match.makeMove(move); return; }
    if (pawn && pawn === selected) { clear(); return; }
    if (pawnMoves.some(candidate => candidate.to === to)) {
      setFeedback(null);
      setTile(null);
      setIntent(intent === to ? null : to);
      return;
    }
    if (selected && tile) {
      const origin = board.positions[selected];
      if (!pawn || (origin && adjacent(origin).includes(to))) { inform(explain(board, chosen, selected, to, tile), to); return; }
    }
    if (pawn) { onPawn(pawn, to); return; }
    if (selected && pawnMoves[0]) inform(explain(board, chosen, selected, to, pawnMoves[0].tile), to);
    else if (board.closed.includes(to)) inform('This starting space is permanently closed.', to);
    else if (to === REGALIA) inform('Select your Chosen Pawn to see whether it can claim the Regalia.', to);
    else inform('Select a pawn or action tile first.', to);
  }

  function open(which: typeof dialog) { setNotice(''); setDialog(which); }
  function toggleConceal() {
    setShowQuarry(false);
    setHidden(value => !value);
  }
  function nextLesson() {
    if (match.lessonPass && match.lesson === lessons.length - 1) match.home();
    else match.tutorial(match.lesson + (match.lessonPass ? 1 : 0));
  }
  async function copyRoom(link: boolean) {
    const code = match.connection?.code;
    if (!code) return;
    const url = new URL(location.href);
    url.searchParams.set('room', code);
    try {
      await navigator.clipboard.writeText(link ? url.href : code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1700);
    } catch { inform('Copy the room code shown above the board.'); }
  }

  let guidance = 'Select a pawn or action tile.';
  if (!playing) guidance = 'A two-player game of strategy and deduction.';
  else if (choosing) guidance = 'Review the starting board and action queue before you choose.';
  else if (handoff !== null) guidance = 'Hand over the device when you are ready.';
  else if (finished) guidance = reasons[board.result!.reason];
  else if (match.lessonDone) guidance = match.lessonPass ? 'Lesson complete.' : 'Try the lesson again to complete its goal.';
  else if (match.aiFailure) guidance = match.aiFailure;
  else if (mode === 'online' && !match.snapshot?.joined) guidance = 'Share the room code to invite a player.';
  else if (pending) guidance = 'Sending your action…';
  else if (match.offline) guidance = 'Reconnecting to the room…';
  else if (mode === 'observe') guidance = match.paused ? 'Simulation paused.' : 'The computer is thinking.';
  else if (board.phase === 'choosing') guidance = 'Waiting for the other player to choose an identity.';
  else if (!isTurn) guidance = mode === 'solo' ? 'Opponent is thinking.' : "Wait for your opponent's turn.";
  else if (awaitingTile) guidance = intent ? 'Choose a tile in the action queue.' : 'Choose a glowing action tile for the ' + selected + '.';
  else if (tile && intent && marked.some(move => move.to === intent)) guidance = 'Tap the marked destination again to move.';
  else if (marked.some(move => move.to === REGALIA)) guidance = 'You can claim the Regalia.';
  else if (marked.length && marked.every(move => move.capture)) guidance = 'Choose a highlighted pawn to capture.';
  else if (marked.length) guidance = 'Select a highlighted destination.';
  const turnLabel = !playing ? 'Board preview' : mode === 'tutorial' ? 'Practice turn' : finished ? 'Match complete' :
    board.phase === 'choosing' ? 'Identity selection' : mode === 'solo' || mode === 'online' ? isTurn ? 'Your turn' : "Opponent's turn" : 'Player ' + (board.turn + 1);
  const won = board.result?.winner;
  const outcome = won === null ? 'Draw' : (mode === 'solo' || mode === 'online') && match.match?.seat !== null
    ? won === match.match?.seat ? 'You win' : 'Opponent wins' : 'Player ' + ((won ?? 0) + 1) + ' wins';

  return <>
    <header className="site-header">
      <div className="header-wrap">
        <button className="brand" onClick={match.home} aria-label="Regalia home"><span><Icon name="crown" size={24}/></span><strong>REGALIA</strong></button>
        <nav aria-label="Main navigation">
          {playing && <button aria-label="Play menu" onClick={match.home}><span className="desktop-label">Play menu</span><span className="mobile-label">Menu</span></button>}
          <button aria-label="How to play" onClick={() => open('rules')}><Icon name="book" size={18}/><span className="rule-label">How to play</span><span className="compact-label">Rules</span></button>
          <button onClick={() => open('settings')} aria-label="Settings"><Icon name="settings" size={19}/><span className="settings-label">Settings</span></button>
        </nav>
      </div>
    </header>
    <main className="page">
      <section className="page-heading">
        <div>{playing && <span className="kicker"><span className="small-diamond"/>THE ROYAL COURT</span>}<h1 className={playing ? undefined : 'home-wordmark'}>{labels[mode]}</h1>
          {!playing && <p>Influence · Intrigue · Power</p>}
          {mode === 'tutorial' && <p>{lessons[match.lesson].title} · {match.lesson + 1} of {lessons.length}</p>}
        </div>
        <div className="heading-aside">{playing ? <span className="match-chip"><Icon name={mode === 'online' ? 'online' : 'crest'} size={16}/>{mode === 'solo' || mode === 'observe' ? match.level : mode === 'online' ? 'Private room' : mode === 'local' ? 'Pass & play' : 'Practice'}</span>
          : <span className="match-chip"><Icon name="pair" size={17}/>2 players</span>}</div>
      </section>
      <div className="table-layout">
        <section className={'table card' + (finished ? ' victory' : '')} aria-label="Play area">
          <div className="turn-bar">
            <div className="turn-context"><span className={'turn-indicator' + (isTurn ? ' live' : '')}/><div><strong>{turnLabel}</strong><span aria-live="polite" role="status" className={feedback || notice ? 'feedback' : ''} key={feedback?.tick ?? 0}>{feedback?.text || notice || guidance}</span></div></div>
            <span className="turn-number">{playing && board.phase !== 'choosing' ? 'TURN ' + (finished ? last?.number ?? board.number : board.number) : <Icon name="crown" size={19}/>}</span>
          </div>
          {mode === 'online' && match.connection && <div className="room-strip"><span>Room <strong>{match.connection.code}</strong></span><button onClick={() => void copyRoom(false)}>Copy code</button><button onClick={() => void copyRoom(true)}>{copied ? 'Copied' : 'Copy link'}</button></div>}
          {mode === 'tutorial' && <div className="tutorial-strip"><Icon name="book" size={17}/><span>{lessons[match.lesson].hint}</span></div>}
          <div className="board-case">
            <Board board={board} selected={choosing ? identityPreview : selected} playable={isTurn ? playable : undefined} marked={marked}
              preview={awaitingTile} intent={intent} tracking={tracked}
              invalid={feedback?.space} onSpace={canInteract ? onSpace : undefined} onClear={canInteract ? clear : undefined}/>
          </div>
          {playing && !choosing && <footer className="table-footer">
            {mode === 'tutorial' && <div className="lesson-controls">
              <button className="text-button" onClick={match.home}>Exit tutorial</button>
              {match.lessonDone && <button className="primary" onClick={nextLesson}>{!match.lessonPass ? 'Retry lesson' : match.lesson === lessons.length - 1 ? 'Finish tutorial' : 'Next lesson'}</button>}
            </div>}
            <button className="text-button" onClick={() => open('history')}><Icon name="time" size={16}/>History</button>
          </footer>}
        </section>
        <aside className="side-panel" aria-label="Match controls">
          {!playing ? <Start level={match.level} onLevel={match.setLevel} start={match.start} resume={match.resume} saves={match.saves}
            connection={match.connection} online={() => open('online')} reconnect={() => void match.connect('resume', '')}
            tutorial={() => match.tutorial()}/> : <>
            {finished && <section className="card result-card" aria-live="polite"><span className="result-emblem"><Icon name="crown" size={26}/></span>
              <div><h2>{outcome}</h2><p>{reasons[board.result!.reason]}{board.result!.revealed && ' · ' + board.result!.revealed}</p></div>
              <button className="primary" onClick={match.rematch} disabled={pending || (mode === 'online' && !!match.snapshot?.rematch[match.match?.seat ?? 0])}>{mode === 'online' && match.snapshot?.rematch[match.match?.seat ?? 0] ? 'Waiting for rematch' : 'Rematch'}</button>
            </section>}
            {choosing && <IdentityCards hand={choosing.hand} board={board} preview={identityPreview} pending={pending}
              onPreview={setIdentityPreview} onChoose={match.selectIdentity}/>}
            <Queue board={board} active={isTurn ? usable : undefined} choices={choices} selected={tile}
              pendingPawn={awaitingTile && intent ? selected : null} previewPawn={choosing ? identityPreview : null}
              onTile={canInteract ? onTile : undefined}/>
            {privateView?.chosen && <Dossier own={privateView} board={board} hidden={hidden} highlighted={showQuarry}
              onToggle={toggleConceal} onHighlight={() => setShowQuarry(value => !value)}/>}
            {!finished && !choosing && mode !== 'tutorial' && <div className="game-controls">
              {mode === 'observe' && <><button className="secondary-button" onClick={match.togglePause}>{match.paused ? 'Resume' : 'Pause'}</button>
                {match.paused && <button className="secondary-button" onClick={match.stepOnce}>Single turn</button>}</>}
              {mode !== 'online' && <button className="secondary-button" onClick={() => open('restart')}>Restart</button>}
              {mode !== 'observe' && (mode !== 'online' || match.snapshot?.joined) && <button className="secondary-button" onClick={() => open('resign')}><Icon name="flag" size={17}/>Resign</button>}
              {match.aiFailure && <button className="secondary-button" onClick={match.retryAI}>Retry computer</button>}
            </div>}
          </>}
        </aside>
      </div>
    </main>
    {dialog === 'rules' && <Modal title="How to play" close={() => open(null)}><Rules start={() => match.tutorial()}/></Modal>}
    {dialog === 'history' && <Modal title="Move history" close={() => open(null)}><History board={board}/></Modal>}
    {dialog === 'settings' && <Modal title="Settings" close={() => open(null)}>
      <div className="settings-list">
        <label>Appearance<select value={settings.theme} onChange={event => match.setSettings({ ...settings, theme: event.target.value as 'light' | 'dark' })}><option value="dark">Midnight</option><option value="light">Ivory</option></select></label>
        <label>Move highlights<select value={settings.highlights} onChange={event => match.setSettings({ ...settings, highlights: event.target.value === 'outline' ? 'outline' : 'fill' })}><option value="fill">Fill</option><option value="outline">Outline</option></select></label>
        <label>Monochrome pawns<input type="checkbox" checked={settings.monochrome} onChange={event => match.setSettings({ ...settings, monochrome: event.target.checked })}/></label>
        <label>Red–green colorblind mode<input type="checkbox" checked={settings.colorblind} onChange={event => match.setSettings({ ...settings, colorblind: event.target.checked })}/></label>
        <label>Sound effects<input type="checkbox" checked={settings.sound} onChange={event => { if (event.target.checked) armAudio(); match.setSettings({ ...settings, sound: event.target.checked }); }}/></label>
        <label>Random first player in new offline matches<input type="checkbox" checked={settings.randomFirst} onChange={event => match.setSettings({ ...settings, randomFirst: event.target.checked })}/></label>
        <label>Animations<input type="checkbox" checked={settings.motion} onChange={event => match.setSettings({ ...settings, motion: event.target.checked })}/></label>
      </div>
    </Modal>}
    {dialog === 'online' && <Modal title="Play online" close={() => open(null)}>
      <p className="secondary">Create a private room or enter a code from the other player.</p>
      <label className="online-first"><input type="checkbox" checked={experienced} onChange={event => setExperienced(event.target.checked)}/>Both players have played before</label>
      <button className="primary full" disabled={pending} onClick={() => void match.connect('host', '', experienced)}><Icon name="online"/>Create a room</button>
      <form className="join-form" onSubmit={event => { event.preventDefault(); void match.connect('join', room); }}>
        <label htmlFor="room-code">Private room code</label>
        <div><input id="room-code" value={room} placeholder="Enter 10 characters" autoCapitalize="characters" autoComplete="off" spellCheck={false} onChange={event => setRoom(roomInput(event.target.value))}/>
          <button className="secondary-button" disabled={pending || room.length !== 10} type="submit">Join room</button></div>
      </form>
      {notice && <p role="alert" className="feedback">{notice}</p>}
    </Modal>}
    {dialog === 'resign' && <Modal title="Resign this match?" close={() => open(null)}>
      <p className="secondary">The other player will win this round.</p>
      <button className="primary" onClick={match.concede}>Resign match</button>
    </Modal>}
    {dialog === 'restart' && <Modal title="Restart this match?" close={() => open(null)}>
      <p className="secondary">Start again with a new board setup and a fresh hand.</p>
      <button className="primary" onClick={match.rematch}>Restart match</button>
    </Modal>}
    {dialog === null && handoff !== null && <Modal title={'Pass to Player ' + (handoff + 1)}>
      <p className="secondary">Hand over the device before revealing the next player’s private information.</p>
      <div className="dialog-actions"><button className="primary" onClick={match.confirmHandoff}><Icon name="lock"/>I’m Player {handoff + 1}</button>
        <button className="secondary-button" onClick={match.home}>Save and exit</button></div>
    </Modal>}
  </>;
}






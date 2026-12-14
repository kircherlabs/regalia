import type { Level } from '../ai/strategy.ts';
import { LEVELS } from '../ai/strategy.ts';
import type { LocalMode, Saves } from './session.ts';
import type { Connection } from '../net/protocol.ts';
import { Icon } from './icons.tsx';

const labels = { solo: 'Computer', local: 'Local', observe: 'Simulation' };
type Props = {
  level: Level; onLevel: (level: Level) => void; start: (mode: LocalMode, experienced?: boolean) => void;
  resume: (mode: LocalMode) => void; saves: Saves; connection: Connection | null;
  online: () => void; reconnect: () => void; tutorial: () => void;
};
export function Start({ level, onLevel, start, resume, saves, connection, online, reconnect, tutorial }: Props) {
  return <>
    <section className="card start-card">
      <h2>Start a match</h2>
      <button className="primary start-primary" onClick={() => start('solo')}><Icon name="user" size={22}/><span>Play computer</span></button>
      <div className="level-picker" role="group" aria-label="Computer difficulty">{LEVELS.map(value =>
        <button key={value} type="button" onClick={() => onLevel(value)} aria-pressed={level === value}>{value}</button>)}</div>
      <div className="start-choices">
        <button className="mode-choice" onClick={() => start('local')}><span className="mode-emblem"><Icon name="pair"/></span><span><strong>Local multiplayer</strong><small>Two players on this device</small></span></button>
        <button className="mode-choice" onClick={online}><span className="mode-emblem"><Icon name="online"/></span><span><strong>Play online</strong><small>Invite a player with a private code</small></span></button>
        <button className="mode-choice" onClick={() => start('observe', true)}><span className="mode-emblem"><Icon name="eye"/></span><span><strong>Watch the computer</strong><small>Computer versus computer</small></span></button>
      </div>
    </section>
    {(Object.keys(saves).length > 0 || connection) && <section className="card resume-card">
      <h2>Resume a match</h2>
      {Object.keys(saves).map(mode => <button className="secondary-button" key={mode} onClick={() => resume(mode as LocalMode)}>{labels[mode as LocalMode]} · Turn {saves[mode as LocalMode]!.game.board.number}</button>)}
      {connection && <button className="secondary-button" onClick={reconnect}>Reconnect to room {connection.code}</button>}
    </section>}
    <section className="card tutorial-card"><span className="mode-emblem"><Icon name="book" size={21}/></span><div><h2>Learn at the table</h2><p>Try a few guided turns.</p><button className="text-button gold-text" onClick={tutorial}>Start tutorial</button></div></section>
  </>;
}



import { useEffect, useRef, useState } from 'react';
import type { AIRequest } from '../ai/worker.ts';
import type { Level } from '../ai/strategy.ts';
import { choose, other, play, resign, setup, view } from '../game/rules.ts';
import type { Game, Move, Pawn, Player } from '../game/rules.ts';
import { createRoom, getRoom, joinRoom, savedRoom, sendCommand, storeRoom } from '../net/client.ts';
import type { Connection, Snapshot, Welcome } from '../net/protocol.ts';
import { applySettings, armAudio, cueForMove, readSaves, readSettings, sound, writeSaves } from './session.ts';
import type { LocalMode, Mode } from './session.ts';
import { lessons, makeLesson } from './tutorial.ts';

const nameFor = (mode: Mode) => (mode === 'solo' || mode === 'local' || mode === 'observe') ? mode : null;
const message = (error: unknown) => error instanceof Error ? error.message : 'The action could not be completed.';
export type Dialog = 'rules' | 'history' | 'settings' | 'online' | 'resign' | 'restart' | null;

export function useMatch() {
  const [mode, setMode] = useState<Mode>('home');
  const [dialog, setDialog] = useState<Dialog>(() => new URLSearchParams(location.search).has('room') ? 'online' : null);
  const [settings, setSettings] = useState(readSettings);
  const [level, setLevel] = useState<Level>('Medium');
  const [saves, setSaves] = useState(readSaves);
  const [game, setGame] = useState<Game | null>(null);
  const gameRef = useRef<Game | null>(null);
  const [seat, setSeat] = useState<Player>(0);
  const [handoff, setHandoff] = useState<Player | null>(null);
  const [connection, setConnection] = useState(savedRoom);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  const [offline, setOffline] = useState(false);
  const [notice, setNotice] = useState('');
  const [aiFailure, setAIFailure] = useState('');
  const [aiRetry, setAIRetry] = useState(0);
  const [paused, setPaused] = useState(false);
  const [step, setStep] = useState(false);
  const [lesson, setLesson] = useState(0);
  const [lessonResult, setLessonResult] = useState<'success' | 'retry' | null>(null);
  const lessonDone = mode === 'tutorial' && lessonResult !== null;
  const lessonPass = lessonResult === 'success';
  const heard = useRef<{ scope: string; number: number } | null>(null);

  const match = mode === 'home' ? null : mode === 'online' ? snapshot : game && view(game, mode === 'observe' || handoff !== null ? null : seat);
  const board = match?.board;
  const privateView = match?.private ?? null;
  const isTurn = !!board && board.phase === 'playing' && privateView?.chosen && match?.seat === board.turn && handoff === null && !lessonDone;
  const aiSeat = mode === 'solo' ? 1 : mode === 'observe' && game ? game.board.phase === 'choosing' ? game.seats[0].chosen ? 1 : 0 : game.board.turn : null;
  const aiThinking = !!(game && aiSeat !== null && game.board.phase !== 'finished' && !aiFailure &&
    (game.board.phase === 'choosing' ? !game.seats[aiSeat].chosen : game.board.turn === aiSeat && (!paused || step)));
  useEffect(() => applySettings(settings), [settings]);
  useEffect(() => {
    const scope = mode === 'online' ? 'online/' + connection?.code + '/' + snapshot?.round : mode;
    const move = board?.history.at(-1);
    const number = move?.number ?? 0;
    const last = heard.current;
    heard.current = { scope, number };
    if (settings.sound && move && last?.scope === scope && number > last.number) {
      sound(cueForMove(move, mode === 'local' || mode === 'observe' ? null : privateView?.chosen ?? null));
    }
  }, [board, connection?.code, mode, privateView?.chosen, settings.sound, snapshot?.round]);

  function commit(next: Game, kind: Mode = mode, difficulty: Level = level) {
    gameRef.current = next;
    setGame(next);
    const slot = nameFor(kind);
    if (slot) setSaves(current => {
      const updated = { ...current, [slot]: { game: next, level: difficulty } };
      writeSaves(updated);
      return updated;
    });
  }
  function start(kind: LocalMode, randomFirst = mode === kind || settings.randomFirst) {
    if (settings.sound) armAudio();
    setDialog(null);
    setNotice('');
    setAIFailure('');
    const next = setup(randomFirst ? (Math.random() < .5 ? 0 : 1) : 0);
    setHandoff(kind === 'local' ? next.board.first : null);
    setSeat(0);
    setPaused(false);
    setStep(false);
    setMode(kind);
    commit(next, kind);
  }
  function resume(kind: LocalMode) {
    const save = saves[kind];
    if (!save) return;
    if (settings.sound) armAudio();
    const { game: next } = save;
    setNotice('');
    setAIFailure('');
    setSeat(0);
    setPaused(kind === 'observe');
    setStep(false);
    setLevel(save.level);
    setMode(kind);
    if (kind === 'local' && next.board.phase !== 'finished') {
      const recipient = next.board.phase === 'choosing' && next.seats[next.board.first].chosen ? other(next.board.first) : next.board.turn;
      setHandoff(recipient);
    } else setHandoff(null);
    commit(next, kind, save.level);
  }
  function home() {
    setLessonResult(null);
    gameRef.current = null;
    setGame(null);
    setMode('home');
    setNotice('');
    setDialog(null);
    setHandoff(null);
    setSnapshot(null);
  }
  function tutorial(index = 0) {
    if (settings.sound) armAudio();
    setLessonResult(null);
    setLesson(index);
    setHandoff(null);
    setSeat(0);
    setDialog(null);
    setNotice('');
    setMode('tutorial');
    commit(makeLesson(index), 'tutorial');
  }
  function confirmHandoff() {
    if (handoff === null) return;
    setSeat(handoff);
    setHandoff(null);
  }
  useEffect(() => {
    if (!aiThinking || !game || aiSeat === null) return;
    const kind = game.board.phase === 'choosing' ? 'choose' : 'move';
    const task: AIRequest = { kind, level, input: { board: game.board, seat: aiSeat, private: { ...game.seats[aiSeat] } } };
    let worker: Worker | undefined;
    let watchdog: number | undefined;
    const fail = () => { worker?.terminate(); setAIFailure('The computer could not finish searching.'); };
    const timer = window.setTimeout(() => {
      try { worker = new Worker(new URL('../ai/worker.ts', import.meta.url), { type: 'module' }); }
      catch { fail(); return; }
      watchdog = window.setTimeout(fail, 15000);
      worker.onerror = fail;
      worker.onmessage = ({ data }: MessageEvent<{ result?: Pawn | Move; error?: string }>) => {
        worker?.terminate();
        window.clearTimeout(watchdog);
        if (data.error || !data.result) { fail(); return; }
        if (gameRef.current !== game) return;
        try {
          const next = kind === 'choose' ? choose(game, aiSeat, data.result as Pawn) : play(game, aiSeat, data.result as Move);
          if (kind === 'move') setStep(false);
          commit(next);
        } catch { fail(); }
      };
      worker.postMessage(task);
    }, kind === 'choose' ? 110 : mode === 'observe' ? 500 : 260);
    return () => { window.clearTimeout(timer); window.clearTimeout(watchdog); worker?.terminate(); };
  }, [aiThinking, game, aiSeat, level, mode, aiRetry]);
  function retryAI() { setAIFailure(''); setAIRetry(value => value + 1); }
  function acceptRoom(value: Welcome) {
    setConnection(value.connection);
    storeRoom(value.connection);
    setSnapshot(value.snapshot);
    setHandoff(null);
    setOffline(false);
    setDialog(null);
    setMode('online');
    const url = new URL(location.href);
    url.searchParams.delete('room');
    history.replaceState(null, '', url);
  }
  async function connect(action: 'host' | 'join' | 'resume', code: string, experienced = false) {
    if (submitting.current) return;
    if (settings.sound) armAudio();
    submitting.current = true;
    setPending(true);
    setNotice('');
    try {
      if (action === 'resume') {
        if (!connection) throw new Error('No saved room was found.');
        acceptRoom({ connection, snapshot: await getRoom(connection) });
      } else acceptRoom(await (action === 'host' ? createRoom(experienced) : joinRoom(code)));
    } catch (error) { setNotice(message(error)); }
    finally { submitting.current = false; setPending(false); }
  }
  useEffect(() => {
    if (mode !== 'online' || !connection) return;
    const controller = new AbortController();
    let timer: number;
    async function poll() {
      try {
        const next = await getRoom(connection!, controller.signal);
        if (controller.signal.aborted) return;
        setSnapshot(current => !current || current.version <= next.version ? next : current);
        setOffline(false);
      } catch {
        if (!controller.signal.aborted) setOffline(true);
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(poll, 1050);
      }
    }
    timer = window.setTimeout(poll, 750);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [connection, mode]);
  async function onlineAction(action: Parameters<typeof sendCommand>[1]) {
    if (submitting.current || !connection) return;
    submitting.current = true;
    setPending(true);
    try {
      const next = await sendCommand(connection, action);
      setSnapshot(current => !current || current.version <= next.version ? next : current);
      setNotice('');
    } catch (error) { setNotice(message(error)); }
    finally { submitting.current = false; setPending(false); }
  }
  function selectIdentity(pawn: Pawn) {
    if (settings.sound) armAudio();
    if (mode === 'online' && snapshot) { void onlineAction({ kind: 'choose', pawn, round: snapshot.round }); return; }
    const current = gameRef.current;
    if (!current || current.seats[seat].chosen) return;
    try {
      const next = choose(current, seat, pawn);
      if (mode === 'local') setHandoff(next.board.phase === 'choosing' ? other(seat) : next.board.first);
      commit(next);
      setNotice('');
    } catch (error) { setNotice(message(error)); }
  }
  function makeMove(move: Move) {
    if (!isTurn || submitting.current) return;
    if (settings.sound) armAudio();
    if (mode === 'online' && snapshot) {
      void onlineAction({ kind: 'move', move, round: snapshot.round, version: snapshot.version });
      return;
    }
    const current = gameRef.current;
    if (!current || current.board !== board) return;
    try {
      const next = play(current, seat, move);
      if (mode === 'local' && !next.board.result) setHandoff(next.board.turn);
      if (mode === 'tutorial') setLessonResult(lessons[lesson].goal(move) ? 'success' : 'retry');
      commit(next);
      setNotice('');
    } catch (error) { setNotice(message(error)); }
  }
  function concede() {
    setDialog(null);
    if (mode === 'online' && snapshot) { void onlineAction({ kind: 'resign', round: snapshot.round }); return; }
    const current = gameRef.current;
    if (current && current.board.phase !== 'finished') {
      setHandoff(null);
      commit(resign(current, mode === 'observe' ? current.board.turn : seat));
    }
  }
  function rematch() {
    if (mode === 'online' && snapshot) { void onlineAction({ kind: 'rematch', round: snapshot.round }); return; }
    const local = nameFor(mode);
    if (local) start(local, true);
  }
  function togglePause() { setPaused(value => !value); setStep(false); }
  return {
    mode, board, match, privateView, isTurn, handoff, confirmHandoff, aiThinking, aiFailure, retryAI, dialog, setDialog,
    settings, setSettings, level, setLevel, saves, connection, snapshot, offline, pending, notice, setNotice,
    start, resume, home, connect, selectIdentity, makeMove, concede, rematch,
    paused, togglePause, stepOnce: () => setStep(true), tutorial, lesson, lessonDone, lessonPass,
  };
}




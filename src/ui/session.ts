import type { Level } from '../ai/strategy.ts';
import { QUARRY } from '../game/rules.ts';
import type { Game, Move, Pawn } from '../game/rules.ts';
import { readWithLegacyKey } from '../storage.ts';

export type Mode = 'home' | 'solo' | 'local' | 'online' | 'observe' | 'tutorial';
export type LocalMode = 'solo' | 'local' | 'observe';
export type Save = { game: Game; level: Level };
export type Saves = Partial<Record<LocalMode, Save>>;
export type Settings = { theme: 'light' | 'dark'; sound: boolean; motion: boolean; randomFirst: boolean; monochrome: boolean; colorblind: boolean; highlights: 'outline' | 'fill' };
export const defaultSettings: Settings = { theme: 'dark', sound: false, motion: true, randomFirst: false, monochrome: false, colorblind: false, highlights: 'fill' };
const saveKey = 'regalia-saves-v1';
const settingsKey = 'regalia-settings-v1';

export function readSaves(): Saves {
  try {
    const saved = JSON.parse(readWithLegacyKey(saveKey) || '{}') as Saves;
    return Object.fromEntries(Object.entries(saved).filter(([, value]) => value?.game?.board?.queue?.length === 8 && value.game.seats?.length === 2));
  } catch { return {}; }
}
export function writeSaves(saves: Saves) {
  try { localStorage.setItem(saveKey, JSON.stringify(saves)); } catch { /* Disabled storage. */ }
}
export function readSettings(): Settings {
  try {
    const saved = JSON.parse(readWithLegacyKey(settingsKey) || '{}');
    return {
      theme: saved.appearanceVersion === 2 && saved.theme === 'light' ? 'light' : 'dark', motion: saved.motion !== false,
      sound: saved.sound === true, randomFirst: saved.randomFirst === true, monochrome: saved.monochrome === true,
      colorblind: saved.colorblind === true,
      // Older saves recorded Outline even when the player never chose it.
      highlights: saved.highlightsVersion === 2 && saved.highlights === 'outline' ? 'outline' : 'fill',
    };
  } catch { return defaultSettings; }
}
export function applySettings(settings: Settings) {
  document.documentElement.dataset.theme = settings.theme;
  document.documentElement.dataset.motion = settings.motion ? 'on' : 'off';
  document.documentElement.dataset.pawns = settings.monochrome ? 'mono' : 'color';
  document.documentElement.dataset.colorblind = settings.colorblind ? 'on' : 'off';
  document.documentElement.dataset.highlights = settings.highlights;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', settings.theme === 'dark' ? '#1b2029' : '#f4f1e8');
  try { localStorage.setItem(settingsKey, JSON.stringify({ ...settings, appearanceVersion: 2, highlightsVersion: 2 })); } catch { /* Disabled storage. */ }
}

let audio: AudioContext | undefined;
type Cue = 'move' | 'capture' | 'quarry' | 'regalia';
type Note = { frequency: number; end: number; delay: number; duration: number; volume: number; type?: OscillatorType };
const cues: Record<Cue, Note[]> = {
  move: [{ frequency: 330, end: 145, delay: 0, duration: .075, volume: .055, type: 'triangle' }],
  capture: [{ frequency: 165, end: 60, delay: 0, duration: .13, volume: .075, type: 'triangle' }],
  quarry: [
    { frequency: 427, end: 306, delay: 0, duration: .11, volume: .068, type: 'triangle' },
    { frequency: 293, end: 178, delay: .075, duration: .15, volume: .06, type: 'triangle' },
  ],
  regalia: [
    { frequency: 392, end: 392, delay: 0, duration: .22, volume: .06 },
    { frequency: 494, end: 494, delay: .07, duration: .24, volume: .06 },
    { frequency: 587, end: 587, delay: .14, duration: .27, volume: .06 },
    { frequency: 784, end: 784, delay: .21, duration: .37, volume: .06 },
  ],
};
export function cueForMove(move: Move, chosen: Pawn | null): Cue {
  if (move.to === 'regalia') return 'regalia';
  if (!move.capture) return 'move';
  return chosen && (QUARRY[chosen] as readonly Pawn[]).includes(move.capture) ? 'quarry' : 'capture';
}

export function armAudio() {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume().catch(() => {});
  } catch { /* Audio is optional. */ }
}

export function sound(cue: Cue) {
  const context = audio;
  if (!context || context.state !== 'running') return;
  for (const note of cues[cue]) {
    const start = context.currentTime + note.delay;
    const end = start + note.duration;
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.type = note.type ?? 'sine';
    tone.frequency.setValueAtTime(note.frequency, start);
    tone.frequency.exponentialRampToValueAtTime(note.end, end);
    volume.gain.setValueAtTime(.001, start);
    volume.gain.exponentialRampToValueAtTime(note.volume, start + .008);
    volume.gain.exponentialRampToValueAtTime(.001, end);
    tone.connect(volume).connect(context.destination);
    tone.start(start);
    tone.stop(end);
  }
}



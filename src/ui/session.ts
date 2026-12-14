import type { Level } from '../ai/strategy.ts';
import type { Game } from '../game/rules.ts';

export type Mode = 'home' | 'solo' | 'local' | 'online' | 'observe' | 'tutorial';
export type LocalMode = 'solo' | 'local' | 'observe';
export type Save = { game: Game; level: Level };
export type Saves = Partial<Record<LocalMode, Save>>;
export type Settings = { theme: 'light' | 'dark'; sound: boolean; motion: boolean; randomFirst: boolean; monochrome: boolean };
export const defaultSettings: Settings = { theme: 'light', sound: false, motion: true, randomFirst: false, monochrome: false };
const saveKey = 'enthrone-saves-v1';
const settingsKey = 'enthrone-settings-v1';

export function readSaves(): Saves {
  try {
    const saved = JSON.parse(localStorage.getItem(saveKey) || '{}') as Saves;
    return Object.fromEntries(Object.entries(saved).filter(([, value]) => value?.game?.board?.queue?.length === 8 && value.game.seats?.length === 2));
  } catch { return {}; }
}
export function writeSaves(saves: Saves) {
  try { localStorage.setItem(saveKey, JSON.stringify(saves)); } catch { /* Disabled storage. */ }
}
export function readSettings(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(settingsKey) || '{}');
    return {
      theme: saved.theme === 'dark' ? 'dark' : 'light', motion: saved.motion !== false,
      sound: saved.sound === true, randomFirst: saved.randomFirst === true, monochrome: saved.monochrome === true,
    };
  } catch { return defaultSettings; }
}
export function applySettings(settings: Settings) {
  document.documentElement.dataset.theme = settings.theme;
  document.documentElement.dataset.motion = settings.motion ? 'on' : 'off';
  document.documentElement.dataset.pawns = settings.monochrome ? 'mono' : 'color';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', settings.theme === 'dark' ? '#1b2029' : '#f4f1e8');
  try { localStorage.setItem(settingsKey, JSON.stringify(settings)); } catch { /* Disabled storage. */ }
}

let audio: AudioContext | undefined;
export function sound(capture: boolean) {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume().catch(() => {});
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.type = 'sine';
    tone.frequency.setValueAtTime(capture ? 190 : 330, audio.currentTime);
    tone.frequency.exponentialRampToValueAtTime(capture ? 80 : 147, audio.currentTime + .09);
    volume.gain.setValueAtTime(.09, audio.currentTime);
    volume.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .13);
    tone.connect(volume).connect(audio.destination);
    tone.start();
    tone.stop(audio.currentTime + .14);
  } catch { /* Audio is optional. */ }
}



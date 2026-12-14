import { pickIdentity, pickMove } from './strategy.ts';
import type { Level, Perspective } from './strategy.ts';

export type AIRequest = { kind: 'choose' | 'move'; level: Level; input: Perspective };
self.onmessage = ({ data }: MessageEvent<AIRequest>) => {
  try {
    const result = data.kind === 'choose' ? pickIdentity(data.input, data.level) : pickMove(data.input, data.level);
    self.postMessage({ result });
  } catch {
    self.postMessage({ error: 'The computer could not finish searching. Try again.' });
  }
};


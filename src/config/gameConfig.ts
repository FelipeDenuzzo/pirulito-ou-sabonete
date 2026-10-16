import type { GameSettings, GameSpeed } from '../types/game';

export interface SpeedRange {
  minSeconds: number;
  maxSeconds: number;
}

export const SPEED_CONFIG: Record<GameSpeed, SpeedRange> = {
  tranquilo: {
    minSeconds: 1.2,
    maxSeconds: 2.0,
  },
  normal: {
    minSeconds: 0.6,
    maxSeconds: 1.3,
  },
  rapido: {
    minSeconds: 0.3,
    maxSeconds: 0.7,
  },
};

export const ENTERTAINMENT_CONFIG = {
  minCommandsBeforeInsertion: 4,
  maxCommandsBeforeInsertion: 7,
};

export const DEFAULT_SETTINGS: GameSettings = {
  durationMinutes: 3,
  speed: 'normal',
  recordGame: false,
};

export const RECORDING_CONFIG = {
  videoWidth: 1280,
  videoHeight: 720,
  frameRate: 24,
  videoBitsPerSecond: 1_800_000,
  audioBitsPerSecond: 128_000,
  timesliceMs: 1000,
};

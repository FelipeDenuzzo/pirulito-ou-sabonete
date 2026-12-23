import type { GameSettings, GameSpeed } from '../types/game';

export interface SpeedRange {
  minSeconds: number;
  maxSeconds: number;
}

export const SPEED_CONFIG: Record<GameSpeed, SpeedRange> = {
  tranquilo: {
    minSeconds: 0.7,
    maxSeconds: 1.2,
  },
  normal: {
    minSeconds: 0.3,
    maxSeconds: 0.7,
  },
  rapido: {
    minSeconds: 0.15,
    maxSeconds: 0.35,
  },
};

export const PRE_COMMAND_CONFIG = {
  /** Probabilidade de um intervalo curto aleatório quando fora do cooldown */
  intervalChance: 0.08,
  /** Mínimo de comandos puros entre duas intervenções (frases ou intervalos) */
  minCommandsBetweenInterventions: 5,
  /** Estimativa média de comandos por minuto com os intervalos reduzidos */
  estimatedCommandsPerMinute: 24,
};

export const ENTERTAINMENT_CONFIG = {
  minCommandsBeforeInsertion: 6,
  maxCommandsBeforeInsertion: 10,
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

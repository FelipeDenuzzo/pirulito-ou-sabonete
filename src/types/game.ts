import type { AudioItem } from './audio';

export type GameState =
  | 'preparacao'
  | 'contagem_regressiva'
  | 'fala_inicial'
  | 'espera'
  | 'pre_comando'
  | 'comando'
  | 'troca_mao'
  | 'entretenimento'
  | 'pausa'
  | 'finalizacao'
  | 'resultado';

export type CommandAction = 'lamber' | 'cheirar';

export type GameSpeed = 'tranquilo' | 'normal' | 'rapido';

export type GameDurationMinutes = 1 | 2 | 3 | 5;

export interface GameSettings {
  durationMinutes: GameDurationMinutes;
  speed: GameSpeed;
  recordGame: boolean;
}

export interface ActiveCommandState {
  action: CommandAction;
  audioItem: AudioItem;
  playedAt: number;
}

export interface ActiveEntertainmentState {
  category: 'piadas' | 'curiosidades' | 'frases' | 'intervalos';
  audioItem: AudioItem;
  playedAt: number;
}

export interface ActivePreCommandState {
  category: 'frases' | 'intervalos';
  audioItem: AudioItem;
  targetAction: CommandAction;
  playedAt: number;
}

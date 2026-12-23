import type { AudioCategory, AudioItem } from '../types/audio';
import type { CommandAction, GameSpeed } from '../types/game';
import { ENTERTAINMENT_CONFIG, PRE_COMMAND_CONFIG, SPEED_CONFIG } from '../config/gameConfig';

/**
 * Sorteia "lamber" ou "cheirar" com 50% de probabilidade.
 * Permite repetições consecutivas (sem forçar alternância).
 * Ex: lambe, lambe, lambe, cheira, lambe, cheira, cheira...
 */
export function pickCommandAction(rng: () => number = Math.random): CommandAction {
  return rng() < 0.5 ? 'lamber' : 'cheirar';
}

/**
 * Seleciona um áudio da categoria especificada.
 * Evita repetir o mesmo arquivo imediatamente quando houver mais de uma opção disponível.
 */
export function pickAudioForCategory(
  category: AudioCategory,
  audios: AudioItem[],
  lastPlayedId?: string,
  rng: () => number = Math.random
): AudioItem | null {
  const categoryAudios = audios.filter((a) => a.categoria === category);
  return pickAudioFromPool(categoryAudios, lastPlayedId, rng);
}

/**
 * Seleciona o áudio do comando (lamber ou cheirar), priorizando as versões rápidas.
 * Regra do usuário: as pastas "Cheira rapido" e "lambe rapido" devem ser mais usadas que as normais (ex: ~80% das vezes),
 * trazendo muito mais dinamismo e velocidade para o jogo presencial.
 */
export function pickCommandAudio(
  action: CommandAction,
  audios: AudioItem[],
  lastPlayedId?: string,
  rng: () => number = Math.random,
  rapidWeight: number = 0.8
): AudioItem | null {
  const rapidCat: AudioCategory = action === 'lamber' ? 'lamber_rapido' : 'cheirar_rapido';
  const normalCat: AudioCategory = action === 'lamber' ? 'lamber' : 'cheirar';

  const rapidAudios = audios.filter((a) => a.categoria === rapidCat);
  const normalAudios = audios.filter((a) => a.categoria === normalCat);

  if (rapidAudios.length === 0 && normalAudios.length === 0) {
    return null;
  }

  // Se apenas uma das opções existir
  if (rapidAudios.length === 0) {
    return pickAudioFromPool(normalAudios, lastPlayedId, rng);
  }
  if (normalAudios.length === 0) {
    return pickAudioFromPool(rapidAudios, lastPlayedId, rng);
  }

  // ~80% de chance para áudios rápidos, 20% para normais
  const chooseRapid = rng() < rapidWeight;
  const primaryPool = chooseRapid ? rapidAudios : normalAudios;
  const fallbackPool = chooseRapid ? normalAudios : rapidAudios;

  const chosen = pickAudioFromPool(primaryPool, lastPlayedId, rng);
  return chosen ?? pickAudioFromPool(fallbackPool, lastPlayedId, rng);
}

function pickAudioFromPool(
  pool: AudioItem[],
  lastPlayedId?: string,
  rng: () => number = Math.random
): AudioItem | null {
  if (pool.length === 0) return null;
  if (pool.length === 1) return pool[0];

  const candidates = lastPlayedId
    ? pool.filter((a) => a.id !== lastPlayedId)
    : pool;

  const finalCandidates = candidates.length > 0 ? candidates : pool;
  const index = Math.floor(rng() * finalCandidates.length);
  return finalCandidates[index];
}

/**
 * Fila embaralhada (shuffled queue) que percorre todos os itens antes de repetir.
 */
export class ShuffledCategoryQueue {
  private category: AudioCategory;
  private queue: AudioItem[] = [];
  private allItems: AudioItem[] = [];

  constructor(category: AudioCategory, items: AudioItem[]) {
    this.category = category;
    this.updateItems(items);
  }

  public updateItems(items: AudioItem[]): void {
    this.allItems = items.filter((i) => i.categoria === this.category);
    this.queue = [];
  }

  public next(rng: () => number = Math.random): AudioItem | null {
    if (this.allItems.length === 0) {
      return null;
    }
    if (this.queue.length === 0) {
      this.queue = this.shuffle([...this.allItems], rng);
    }
    return this.queue.shift() ?? null;
  }

  public getRemainingCount(): number {
    return this.queue.length;
  }

  public getTotalCount(): number {
    return this.allItems.length;
  }

  private shuffle(array: AudioItem[], rng: () => number): AudioItem[] {
    const arr = [...array];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
}

/**
 * Gerenciador de cadência para falas pré-comando (Frases e Intervalos).
 * Regras:
 * - Intervenções reduzidas para manter o foco em "lambe pirulito" e "cheira sabonete",
 *   preservando momentos espaçados de distração.
 * - Cota de frases: ~1 a cada 2 minutos (1 min -> 1, 2 min -> 1, 3 min -> 2, 5 min -> 3).
 * - As frases não se repetem na mesma partida.
 * - Intervalos curtos ocasionais (~8%) com cooldown mínimo de comandos entre qualquer intervenção.
 */
export class PreCommandSpeechScheduler {
  private frasesQueue: ShuffledCategoryQueue;
  private intervalosQueue: ShuffledCategoryQueue;
  private maxPhrases: number;
  private phrasesPlayed: number = 0;
  private phraseTargetIndices: Set<number> = new Set();
  private pendingPhraseTrigger: boolean = false;
  private lastInterventionCommandIndex: number = -Infinity;

  constructor(allAudios: AudioItem[], durationMinutes: number = 3) {
    this.frasesQueue = new ShuffledCategoryQueue('frases', allAudios);
    this.intervalosQueue = new ShuffledCategoryQueue('intervalos', this.filterIntervalAudios(allAudios));
    this.maxPhrases = Math.max(1, Math.ceil(durationMinutes / 2));
    this.schedulePhrasePoints(durationMinutes);
  }

  private filterIntervalAudios(allAudios: AudioItem[]): AudioItem[] {
    return allAudios.filter(
      (a) => a.categoria === 'intervalos' && !a.nomeArquivo.toLowerCase().includes('explicar_a_brincadeira')
    );
  }

  public schedulePhrasePoints(durationMinutes: number): void {
    this.maxPhrases = Math.max(1, Math.ceil(durationMinutes / 2));
    this.phrasesPlayed = 0;
    this.pendingPhraseTrigger = false;
    this.lastInterventionCommandIndex = -Infinity;
    this.phraseTargetIndices = new Set();

    const totalCommands = durationMinutes * PRE_COMMAND_CONFIG.estimatedCommandsPerMinute;
    const step = Math.floor(totalCommands / (this.maxPhrases + 1));

    for (let i = 1; i <= this.maxPhrases; i++) {
      const target = Math.max(5, i * step);
      this.phraseTargetIndices.add(target);
    }
  }

  public updateAudios(allAudios: AudioItem[]): void {
    this.frasesQueue.updateItems(allAudios);
    this.intervalosQueue.updateItems(this.filterIntervalAudios(allAudios));
  }

  public reset(durationMinutes: number): void {
    this.schedulePhrasePoints(durationMinutes);
  }

  /**
   * Decide se o próximo comando terá fala pré-comando.
   * Garante a cota espaçada de frases e limita intervalos aleatórios com cooldown.
   */
  public shouldPlayPreSpeech(commandIndex: number, rng: () => number = Math.random): boolean {
    if (commandIndex <= 2) return false;

    // Se é o momento de disparar uma frase da cota agendada
    if (this.phrasesPlayed < this.maxPhrases && this.phraseTargetIndices.has(commandIndex)) {
      this.pendingPhraseTrigger = true;
      this.lastInterventionCommandIndex = commandIndex;
      return true;
    }

    // Respeita cooldown mínimo entre intervenções para não quebrar o ritmo dos comandos
    const commandsSinceLast = commandIndex - this.lastInterventionCommandIndex;
    if (commandsSinceLast < PRE_COMMAND_CONFIG.minCommandsBetweenInterventions) {
      return false;
    }

    // Evita disparar um intervalo aleatório logo antes de uma frase já agendada
    for (const target of this.phraseTargetIndices) {
      if (target > commandIndex && target - commandIndex <= 3) {
        return false;
      }
    }

    // Intervalos curtos ocasionais para distrair sem exagerar (~8%)
    if (rng() < PRE_COMMAND_CONFIG.intervalChance) {
      this.lastInterventionCommandIndex = commandIndex;
      return true;
    }

    return false;
  }

  /**
   * Retorna o áudio pré-comando.
   * Toca uma frase se estiver na cota agendada, caso contrário toca um intervalo curto.
   */
  public getNextPreCommandSpeech(rng: () => number = Math.random): {
    category: 'frases' | 'intervalos';
    item: AudioItem;
  } | null {
    const hasFrases = this.frasesQueue.getTotalCount() > 0;
    const hasIntervalos = this.intervalosQueue.getTotalCount() > 0;

    // 1. Frase agendada da cota do jogo (1 por min, 2 para 2 min, etc.)
    if (this.pendingPhraseTrigger && this.phrasesPlayed < this.maxPhrases && hasFrases) {
      this.pendingPhraseTrigger = false;
      this.phrasesPlayed++;
      const item = this.frasesQueue.next(rng);
      if (item) {
        return { category: 'frases', item };
      }
    }

    // 2. Intervalo curto
    if (hasIntervalos) {
      const item = this.intervalosQueue.next(rng);
      if (item) {
        return { category: 'intervalos', item };
      }
    }

    // 3. Fallback se não houver intervalos e ainda tiver cota de frases
    if (this.phrasesPlayed < this.maxPhrases && hasFrases) {
      this.phrasesPlayed++;
      const item = this.frasesQueue.next(rng);
      if (item) {
        return { category: 'frases', item };
      }
    }

    return null;
  }

  public getPhrasesPlayedCount(): number {
    return this.phrasesPlayed;
  }

  public getMaxPhrases(): number {
    return this.maxPhrases;
  }

  public getTargetIndices(): number[] {
    return Array.from(this.phraseTargetIndices);
  }
}

/**
 * Algoritmo da "Troca de Mão":
 * Decide se a partida terá 0 ou 1 troca de mão no total.
 */
export function decideHandSwapSchedule(
  durationMinutes: number,
  rng: () => number = Math.random
): { willSwap: boolean; triggerAtCommandIndex: number } {
  const willSwap = rng() < 0.65;
  if (!willSwap) {
    return { willSwap: false, triggerAtCommandIndex: -1 };
  }

  const estimatedCommands = durationMinutes * PRE_COMMAND_CONFIG.estimatedCommandsPerMinute;
  const minIndex = Math.max(4, Math.floor(estimatedCommands * 0.35));
  const maxIndex = Math.max(minIndex + 1, Math.floor(estimatedCommands * 0.7));
  const triggerAtCommandIndex = minIndex + Math.floor(rng() * (maxIndex - minIndex + 1));

  return { willSwap: true, triggerAtCommandIndex };
}

/**
 * Sorteia quantos comandos devem ocorrer antes de um intervalo maior (4 a 7 comandos).
 */
export function getNextInsertionThreshold(
  min: number = ENTERTAINMENT_CONFIG.minCommandsBeforeInsertion,
  max: number = ENTERTAINMENT_CONFIG.maxCommandsBeforeInsertion,
  rng: () => number = Math.random
): number {
  return min + Math.floor(rng() * (max - min + 1));
}

/**
 * Calcula o tempo de espera aleatório (em milissegundos) para a velocidade selecionada.
 */
export function calculateWaitTimeMs(speed: GameSpeed, rng: () => number = Math.random): number {
  const config = SPEED_CONFIG[speed];
  const durationSeconds = config.minSeconds + rng() * (config.maxSeconds - config.minSeconds);
  return Math.round(durationSeconds * 1000);
}

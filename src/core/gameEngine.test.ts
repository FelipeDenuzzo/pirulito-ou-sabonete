import { describe, it, expect } from 'vitest';
import {
  pickCommandAction,
  pickAudioForCategory,
  pickCommandAudio,
  ShuffledCategoryQueue,
  PreCommandSpeechScheduler,
  decideHandSwapSchedule,
  calculateWaitTimeMs,
} from './gameEngine';
import type { AudioItem } from '../types/audio';

describe('gameEngine - Comandos e Repetição de Sequência', () => {
  it('permite sequências consecutivas (ex: lambe, lambe, lambe, cheira, lambe, cheira, cheira)', () => {
    let hadLickStreak3 = false;
    let hadSmellStreak2 = false;

    for (let test = 0; test < 100; test++) {
      const sequence: string[] = [];
      for (let i = 0; i < 20; i++) {
        sequence.push(pickCommandAction());
      }
      const seqStr = sequence.join(',');
      if (seqStr.includes('lamber,lamber,lamber')) hadLickStreak3 = true;
      if (seqStr.includes('cheirar,cheirar')) hadSmellStreak2 = true;
    }

    expect(hadLickStreak3).toBe(true);
    expect(hadSmellStreak2).toBe(true);
  });

  it('não repete o mesmo arquivo imediatamente quando houver mais de uma opção', () => {
    const audios: AudioItem[] = [
      { id: 'l1', categoria: 'lamber', caminho: '/a/l1.mp3', nomeArquivo: 'l1.mp3' },
      { id: 'l2', categoria: 'lamber', caminho: '/a/l2.mp3', nomeArquivo: 'l2.mp3' },
      { id: 'l3', categoria: 'lamber', caminho: '/a/l3.mp3', nomeArquivo: 'l3.mp3' },
    ];

    for (let i = 0; i < 50; i++) {
      const picked = pickAudioForCategory('lamber', audios, 'l1');
      expect(picked).not.toBeNull();
      expect(picked?.id).not.toBe('l1');
    }
  });

  it('pickCommandAudio prioriza áudios rápidos (Lambe Rapido e Cheira rapido)', () => {
    const mockAudios: AudioItem[] = [
      { id: 'l_norm1', categoria: 'lamber', caminho: '/l1.mp3', nomeArquivo: 'l1.mp3' },
      { id: 'l_norm2', categoria: 'lamber', caminho: '/l2.mp3', nomeArquivo: 'l2.mp3' },
      { id: 'l_rap1', categoria: 'lamber_rapido', caminho: '/lr1.mp3', nomeArquivo: 'lr1.mp3' },
      { id: 'l_rap2', categoria: 'lamber_rapido', caminho: '/lr2.mp3', nomeArquivo: 'lr2.mp3' },
      { id: 'c_norm1', categoria: 'cheirar', caminho: '/c1.mp3', nomeArquivo: 'c1.mp3' },
      { id: 'c_rap1', categoria: 'cheirar_rapido', caminho: '/cr1.mp3', nomeArquivo: 'cr1.mp3' },
    ];

    let rapidLickCount = 0;
    let normalLickCount = 0;

    for (let i = 0; i < 200; i++) {
      const picked = pickCommandAudio('lamber', mockAudios);
      expect(picked).not.toBeNull();
      if (picked?.categoria === 'lamber_rapido') {
        rapidLickCount++;
      } else {
        normalLickCount++;
      }
    }

    // A versão rápida deve ter ampla maioria (~80%)
    expect(rapidLickCount).toBeGreaterThan(120);
    expect(normalLickCount).toBeGreaterThan(10);
  });
});

describe('gameEngine - Troca de Mão (0 ou 1 vez)', () => {
  it('algoritmo escolhe 0 ou 1 vez e programa no miolo da partida', () => {
    let count0 = 0;
    let count1 = 0;

    for (let i = 0; i < 200; i++) {
      const schedule = decideHandSwapSchedule(3);
      if (schedule.willSwap) {
        count1++;
        expect(schedule.triggerAtCommandIndex).toBeGreaterThanOrEqual(3);
      } else {
        count0++;
        expect(schedule.triggerAtCommandIndex).toBe(-1);
      }
    }

    expect(count0).toBeGreaterThan(20);
    expect(count1).toBeGreaterThan(50);
  });
});

describe('gameEngine - Falas Pré-Comando (1 frase/minuto e intervalos)', () => {
  const mockAudios: AudioItem[] = [
    { id: 'int1', categoria: 'intervalos', caminho: '/i1.mp3', nomeArquivo: 'i1.mp3' },
    { id: 'int2', categoria: 'intervalos', caminho: '/i2.mp3', nomeArquivo: 'i2.mp3' },
    { id: 'fra1', categoria: 'frases', caminho: '/f1.mp3', nomeArquivo: 'f1.mp3' },
    { id: 'fra2', categoria: 'frases', caminho: '/f2.mp3', nomeArquivo: 'f2.mp3' },
    { id: 'fra3', categoria: 'frases', caminho: '/f3.mp3', nomeArquivo: 'f3.mp3' },
    { id: 'fra4', categoria: 'frases', caminho: '/f4.mp3', nomeArquivo: 'f4.mp3' },
  ];

  it('em partida de 1 minuto toca exatamente 1 frase no jogo inteiro', () => {
    const scheduler = new PreCommandSpeechScheduler(mockAudios, 1);
    expect(scheduler.getMaxPhrases()).toBe(1);

    let phraseCount = 0;
    let intervalCount = 0;

    // Simula 30 comandos em 1 minuto
    for (let cmd = 1; cmd <= 30; cmd++) {
      if (scheduler.shouldPlayPreSpeech(cmd)) {
        const speech = scheduler.getNextPreCommandSpeech();
        if (speech?.category === 'frases') phraseCount++;
        if (speech?.category === 'intervalos') intervalCount++;
      }
    }

    expect(phraseCount).toBe(1);
    expect(intervalCount).toBeGreaterThan(0);
  });

  it('em partida de 2 minutos toca exatamente 2 frases no jogo inteiro', () => {
    const scheduler = new PreCommandSpeechScheduler(mockAudios, 2);
    expect(scheduler.getMaxPhrases()).toBe(2);

    let phraseCount = 0;
    let intervalCount = 0;

    // Simula 50 comandos em 2 minutos
    for (let cmd = 1; cmd <= 50; cmd++) {
      if (scheduler.shouldPlayPreSpeech(cmd)) {
        const speech = scheduler.getNextPreCommandSpeech();
        if (speech?.category === 'frases') phraseCount++;
        if (speech?.category === 'intervalos') intervalCount++;
      }
    }

    expect(phraseCount).toBe(2);
    expect(intervalCount).toBeGreaterThan(0);
  });

  it('não repete frases até esgotar todas disponíveis', () => {
    const mockFrases: AudioItem[] = [
      { id: 'f1', categoria: 'frases', caminho: '/f1.mp3', nomeArquivo: 'f1.mp3' },
      { id: 'f2', categoria: 'frases', caminho: '/f2.mp3', nomeArquivo: 'f2.mp3' },
      { id: 'f3', categoria: 'frases', caminho: '/f3.mp3', nomeArquivo: 'f3.mp3' },
    ];

    const queue = new ShuffledCategoryQueue('frases', mockFrases);
    const firstCycle = [queue.next()?.id, queue.next()?.id, queue.next()?.id];
    expect(new Set(firstCycle).size).toBe(3);
  });
});

describe('gameEngine - Tempos de Espera', () => {
  it('calcula tempos corretos para tranquilo (1.2s a 2s)', () => {
    for (let i = 0; i < 50; i++) {
      const wait = calculateWaitTimeMs('tranquilo');
      expect(wait).toBeGreaterThanOrEqual(1200);
      expect(wait).toBeLessThanOrEqual(2000);
    }
  });

  it('calcula tempos corretos para normal (0.6s a 1.3s)', () => {
    for (let i = 0; i < 50; i++) {
      const wait = calculateWaitTimeMs('normal');
      expect(wait).toBeGreaterThanOrEqual(600);
      expect(wait).toBeLessThanOrEqual(1300);
    }
  });

  it('calcula tempos corretos para rápido (0.3s a 0.7s)', () => {
    for (let i = 0; i < 50; i++) {
      const wait = calculateWaitTimeMs('rapido');
      expect(wait).toBeGreaterThanOrEqual(300);
      expect(wait).toBeLessThanOrEqual(700);
    }
  });
});

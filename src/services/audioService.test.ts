import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AudioService } from './audioService';

describe('AudioService - Ciclo de vida e cancelamento seguro', () => {
  let audioService: AudioService;
  let mockAudioInstances: any[] = [];

  beforeEach(() => {
    mockAudioInstances = [];
    audioService = new AudioService();

    // Mock do construtor Audio usando classe (compatível com `new Audio(src)`)
    class MockAudio {
      public src: string;
      public volume: number = 1;
      public paused: boolean = true;
      public preload: string = 'auto';
      private listeners: Record<string, ((...args: any[]) => void)[]> = {};

      constructor(src: string) {
        this.src = src;
        mockAudioInstances.push(this);
      }

      public addEventListener(event: string, callback: (...args: any[]) => void) {
        if (!this.listeners[event]) this.listeners[event] = [];
        this.listeners[event].push(callback);
      }

      public removeEventListener(event: string, callback: (...args: any[]) => void) {
        if (this.listeners[event]) {
          this.listeners[event] = this.listeners[event].filter((cb) => cb !== callback);
        }
      }

      public play() {
        this.paused = false;
        return Promise.resolve();
      }

      public pause() {
        this.paused = true;
      }

      public load() {}

      public removeAttribute(_attr: string) {}

      // Helper para simular eventos emitidos pelo navegador
      public _emit(event: string, ...args: any[]) {
        const list = this.listeners[event] || [];
        list.forEach((cb) => cb(...args));
      }
    }

    (globalThis as any).Audio = MockAudio;
  });

  afterEach(() => {
    audioService.stop();
    vi.restoreAllMocks();
  });

  it('quando stop() é chamado antes do término, onEnded NÃO deve ser disparado', async () => {
    const onEnded = vi.fn();
    const onError = vi.fn();

    audioService.play({
      src: '/audio/comandos/lamber/teste.mp3',
      onEnded,
      onError,
    });

    const activeAudio = mockAudioInstances[0];
    expect(activeAudio).toBeDefined();

    // Interrompe o áudio (ex: fim de jogo ou botão encerrar)
    audioService.stop();

    // Simula evento 'ended' ou 'error' que o browser poderia disparar após stop
    activeAudio._emit('ended');
    activeAudio._emit('error', new Error('AbortError'));

    expect(onEnded).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    expect(audioService.isPlaying()).toBe(false);
  });

  it('quando o browser emite erro de interrupção (AbortError), onError NÃO é disparado se foi cancelado', async () => {
    const onError = vi.fn();

    audioService.play({
      src: '/audio/comandos/cheirar/teste2.mp3',
      onError,
    });

    const activeAudio = mockAudioInstances[0];
    audioService.stop();

    activeAudio._emit('error', new Error('The play() request was interrupted by a new load request'));

    expect(onError).not.toHaveBeenCalled();
  });

  it('se um novo áudio inicia, callbacks do áudio anterior são descartados', async () => {
    const firstOnEnded = vi.fn();
    const secondOnEnded = vi.fn();

    audioService.play({
      src: '/audio/primeiro.mp3',
      onEnded: firstOnEnded,
    });
    const firstAudio = mockAudioInstances[0];

    audioService.play({
      src: '/audio/segundo.mp3',
      onEnded: secondOnEnded,
    });
    const secondAudio = mockAudioInstances[1];

    // O primeiro áudio tenta disparar ended após ter sido substituído
    firstAudio._emit('ended');
    expect(firstOnEnded).not.toHaveBeenCalled();

    // O segundo áudio termina normalmente
    secondAudio._emit('ended');
    expect(secondOnEnded).toHaveBeenCalledTimes(1);
  });

  it('unlock() executa com segurança e não lança exceção em ambiente mock', async () => {
    await expect(audioService.unlock()).resolves.toBeUndefined();
  });

  it('play() sanitiza URLs com espaços codificando corretamente', async () => {
    audioService.play({
      src: '/audio/intervalos/explicar a brincadeira.mp3',
    });
    const instance = mockAudioInstances[0];
    expect(instance.src).toBe('/audio/intervalos/explicar%20a%20brincadeira.mp3');
  });
});

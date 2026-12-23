/**
 * AudioService: Gerenciador de áudio unificado de alta performance para Web & Mobile.
 * - Suporta Web Audio API (AudioContext) com cache em memória (zero latência e sem bloqueios de autoplay no iOS Safari / Android)
 * - Mantém sessão de áudio ativa em modo 'playback' no iOS para respeitar alto-falante e contornar a chave de mudo
 * - Mantém keep-alive inaudível para impedir que o iOS Safari suspenda o AudioContext por inatividade
 * - Fallback imediato para HTMLAudioElement caso o contexto Web Audio falhe ou esteja indisponível
 * - Auto-desbloqueio em qualquer toque na tela (touchstart / click / keydown)
 * - Pré-carregamento em pequenos lotes para não sobrecarregar decodificadores mobile
 * - Impede estritamente sobreposição de múltiplos áudios
 * - Controla volume global e teste de áudio com voz real do jogo
 */

export interface PlayAudioOptions {
  src: string;
  onStart?: () => void;
  onEnded?: () => void;
  onError?: (err: Error) => void;
}

export class AudioService {
  private volume: number = 1.0;
  private isMuted: boolean = false;
  private audioCtx: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private bufferCache: Map<string, AudioBuffer> = new Map();
  private currentSource: AudioBufferSourceNode | null = null;
  private sharedAudio: HTMLAudioElement | null = null;
  private currentAudio: HTMLAudioElement | null = null;
  private currentSessionId: number = 0;
  private currentCleanups: (() => void) | null = null;
  private isUnlocked: boolean = false;
  private keepAliveOscillator: OscillatorNode | null = null;
  private keepAliveGain: GainNode | null = null;
  private recordingDest: MediaStreamAudioDestinationNode | null = null;
  private gameRecordingGain: GainNode | null = null;
  private micSourceNode: MediaStreamAudioSourceNode | null = null;
  private micGainNode: GainNode | null = null;
  private isMicrophoneMode: boolean = false;

  constructor() {
    // Auto-desbloqueio e configuração de sessão de áudio no primeiro toque
    if (typeof window !== 'undefined') {
      const autoUnlock = () => {
        this.unlock().catch(() => {});
      };
      window.addEventListener('touchstart', autoUnlock, { capture: true, passive: true });
      window.addEventListener('touchend', autoUnlock, { capture: true, passive: true });
      window.addEventListener('pointerdown', autoUnlock, { capture: true, passive: true });
      window.addEventListener('click', autoUnlock, { capture: true, passive: true });
      window.addEventListener('keydown', autoUnlock, { capture: true, passive: true });

      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            this.unlock().catch(() => {});
          }
        });
      }
    }
  }

  /**
   * Garante que no iOS Safari/Chrome/Comet (WebKit):
   * - Em modo normal (sem gravação): usa 'playback' para alto-falante máximo mesmo com chave no silencioso.
   * - Em modo gravação (com microfone): usa 'auto' para NÃO bloquear getUserMedia({ audio: true })
   *   e evitar que o iOS redirecione o som para o fone auricular de ligação (que deixa o áudio baixíssimo).
   */
  private ensureAudioSessionPlayback(): void {
    if (typeof navigator !== 'undefined' && 'audioSession' in navigator) {
      try {
        const targetType = this.isMicrophoneMode || this.recordingDest ? 'auto' : 'playback';
        (navigator as unknown as { audioSession: { type: string } }).audioSession.type = targetType;
      } catch {
        // Ignora caso a versão do navegador não permita escrita direta
      }
    }
  }

  /**
   * Deve ser chamado ANTES de navigator.mediaDevices.getUserMedia({ audio: true })
   * para liberar a sessão de áudio do iOS WebKit (sair de 'playback' exclusivo de saída).
   */
  public prepareForMicrophoneCapture(): void {
    this.isMicrophoneMode = true;
    this.ensureAudioSessionPlayback();
  }

  /**
   * Mantém um micro-sinal inaudível contínuo (1Hz a ganho 0.00001) para que
   * o iOS Safari e o Android não suspendam o AudioContext durante intervalos e contagens regressivas.
   */
  private startKeepAlive(): void {
    if (!this.audioCtx || this.keepAliveOscillator) return;
    try {
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.frequency.setValueAtTime(1, this.audioCtx.currentTime);
      gain.gain.setValueAtTime(0.00001, this.audioCtx.currentTime);
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start();
      this.keepAliveOscillator = osc;
      this.keepAliveGain = gain;
    } catch {
      // Ignora se o contexto não suportar criação de oscilador
    }
  }

  public stopKeepAlive(): void {
    if (this.keepAliveOscillator) {
      try {
        this.keepAliveOscillator.stop();
        this.keepAliveOscillator.disconnect();
      } catch {
        // Ignora
      }
      this.keepAliveOscillator = null;
    }
    if (this.keepAliveGain) {
      try {
        this.keepAliveGain.disconnect();
      } catch {
        // Ignora
      }
      this.keepAliveGain = null;
    }
  }

  public getIsUnlocked(): boolean {
    return this.isUnlocked;
  }

  /**
   * Desbloqueia o subsistema de áudio no navegador em resposta direta a um toque do usuário.
   * Destrava Web Audio Context e elemento HTML5 Audio no iOS Safari e Android.
   */
  public async unlock(): Promise<void> {
    this.ensureAudioSessionPlayback();

    try {
      const AudioContextClass =
        typeof window !== 'undefined'
          ? window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
          : undefined;

      if (!this.audioCtx && AudioContextClass) {
        this.audioCtx = new AudioContextClass();
        this.gainNode = this.audioCtx.createGain();
        this.gainNode.gain.setValueAtTime(this.isMuted ? 0 : this.volume, this.audioCtx.currentTime);
        this.gainNode.connect(this.audioCtx.destination);
      }

      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume();
      }

      this.startKeepAlive();

      // Desbloqueia elemento compartilhado HTMLAudioElement para fallback no iOS
      if (typeof Audio !== 'undefined') {
        if (!this.sharedAudio) {
          this.sharedAudio = new Audio();
          if (typeof this.sharedAudio.setAttribute === 'function') {
            this.sharedAudio.setAttribute('playsinline', 'true');
            this.sharedAudio.setAttribute('webkit-playsinline', 'true');
          }
        }
        this.sharedAudio.src =
          'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
        this.sharedAudio.volume = 0;
        const p = this.sharedAudio.play();
        if (p !== undefined) {
          await p.catch(() => {});
        }
        this.sharedAudio.pause();
        this.sharedAudio.volume = this.volume;
      }

      this.isUnlocked = true;
    } catch (e) {
      console.warn('AudioService unlock aviso:', e);
    }
  }

  /**
   * Pré-carrega uma lista de URLs de áudio na memória decodificada (Web Audio API)
   * em lotes controlados (máx 3 simultâneos) para máxima estabilidade mobile.
   */
  public async preload(urls: string[]): Promise<void> {
    if (!this.audioCtx || typeof fetch === 'undefined') return;

    if (this.audioCtx.state === 'suspended') {
      try {
        await this.audioCtx.resume();
      } catch {
        // Ignora
      }
    }

    const toLoad = urls.filter((u) => !this.bufferCache.has(this.normalizeSrc(u)));
    if (toLoad.length === 0) return;

    const BATCH_SIZE = 3;
    for (let i = 0; i < toLoad.length; i += BATCH_SIZE) {
      const batch = toLoad.slice(i, i + BATCH_SIZE);
      await Promise.allSettled(
        batch.map(async (url) => {
          try {
            const safeSrc = this.normalizeSrc(url);
            if (this.bufferCache.has(safeSrc)) return;

            const resp = await fetch(safeSrc);
            if (!resp.ok) return;
            const arrayBuf = await resp.arrayBuffer();
            if (!this.audioCtx) return;
            const buffer = await this.decodeAudio(this.audioCtx, arrayBuf);
            this.bufferCache.set(safeSrc, buffer);
          } catch {
            // Ignora falha individual de preload
          }
        })
      );
    }
  }

  private normalizeSrc(src: string): string {
    try {
      return encodeURI(decodeURI(src));
    } catch {
      return encodeURI(src);
    }
  }

  private decodeAudio(ctx: AudioContext, arrayBuffer: ArrayBuffer): Promise<AudioBuffer> {
    return new Promise((resolve, reject) => {
      const bufferCopy = arrayBuffer.slice(0);
      try {
        const promise = ctx.decodeAudioData(
          bufferCopy,
          (decoded) => resolve(decoded),
          (err) => reject(err)
        );
        if (promise && typeof promise.then === 'function') {
          promise.then(resolve).catch(reject);
        }
      } catch (e) {
        reject(e);
      }
    });
  }

  /**
   * Mistura o áudio do jogo (Web Audio API) + o microfone ambiente em uma única faixa
   * MediaStreamTrack destinada ao MediaRecorder.
   * O microfone vai APENAS para o destino de gravação (nunca para os alto-falantes),
   * evitando microfonia/eco e preservando o áudio do jogo nos alto-falantes.
   */
  public attachMicrophoneForRecording(micStream: MediaStream): MediaStreamTrack | null {
    this.detachMicrophoneForRecording();

    try {
      const AudioContextClass =
        typeof window !== 'undefined'
          ? window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
          : undefined;

      if (!this.audioCtx && AudioContextClass) {
        this.audioCtx = new AudioContextClass();
      }
      if (!this.audioCtx || typeof this.audioCtx.createMediaStreamDestination !== 'function') {
        return null;
      }

      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }

      if (!this.gainNode) {
        this.gainNode = this.audioCtx.createGain();
        this.gainNode.gain.setValueAtTime(this.isMuted ? 0 : this.volume, this.audioCtx.currentTime);
        this.gainNode.connect(this.audioCtx.destination);
      }

      const dest = this.audioCtx.createMediaStreamDestination();
      this.recordingDest = dest;
      this.ensureAudioSessionPlayback();

      // 1. Conecta o áudio do jogo ao gravador (sem interromper a saída nos alto-falantes)
      const gameRecGain = this.audioCtx.createGain();
      gameRecGain.gain.setValueAtTime(1.0, this.audioCtx.currentTime);
      this.gainNode.connect(gameRecGain);
      gameRecGain.connect(dest);
      this.gameRecordingGain = gameRecGain;

      // 2. Conecta o microfone ambiente APENAS ao gravador
      if (micStream.getAudioTracks().length > 0) {
        const micSource = this.audioCtx.createMediaStreamSource(micStream);
        const micGain = this.audioCtx.createGain();
        micGain.gain.setValueAtTime(1.2, this.audioCtx.currentTime);
        micSource.connect(micGain);
        micGain.connect(dest);
        this.micSourceNode = micSource;
        this.micGainNode = micGain;
      }

      return dest.stream.getAudioTracks()[0] ?? null;
    } catch (err) {
      console.warn('Falha ao mixar áudio do jogo e microfone para gravação:', err);
      this.detachMicrophoneForRecording();
      return null;
    }
  }

  public detachMicrophoneForRecording(): void {
    if (this.micSourceNode) {
      try {
        this.micSourceNode.disconnect();
      } catch {
        // Ignora
      }
      this.micSourceNode = null;
    }
    if (this.micGainNode) {
      try {
        this.micGainNode.disconnect();
      } catch {
        // Ignora
      }
      this.micGainNode = null;
    }
    if (this.gameRecordingGain) {
      try {
        if (this.gainNode) {
          this.gainNode.disconnect(this.gameRecordingGain);
        }
        this.gameRecordingGain.disconnect();
      } catch {
        // Ignora
      }
      this.gameRecordingGain = null;
    }
    if (this.recordingDest) {
      try {
        this.recordingDest.stream.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            // Ignora
          }
        });
      } catch {
        // Ignora
      }
      this.recordingDest = null;
    }
    if (this.isMicrophoneMode) {
      this.isMicrophoneMode = false;
      this.ensureAudioSessionPlayback();
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.gainNode && this.audioCtx) {
      this.gainNode.gain.setValueAtTime(this.isMuted ? 0 : this.volume, this.audioCtx.currentTime);
    }
    if (this.currentAudio) {
      this.currentAudio.volume = this.isMuted ? 0 : this.volume;
    }
    if (this.sharedAudio) {
      this.sharedAudio.volume = this.isMuted ? 0 : this.volume;
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  public toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    if (this.gainNode && this.audioCtx) {
      this.gainNode.gain.setValueAtTime(this.isMuted ? 0 : this.volume, this.audioCtx.currentTime);
    }
    if (this.currentAudio) {
      this.currentAudio.volume = this.isMuted ? 0 : this.volume;
    }
    if (this.sharedAudio) {
      this.sharedAudio.volume = this.isMuted ? 0 : this.volume;
    }
    return this.isMuted;
  }

  public getIsMuted(): boolean {
    return this.isMuted;
  }

  /**
   * Toca um arquivo de áudio.
   * Prioridade 1: Web Audio API (zero latência, buffers cacheados, livre de bloqueios)
   * Prioridade 2: Fallback HTMLAudioElement com atributos móveis otimizados
   */
  public async play(options: PlayAudioOptions): Promise<void> {
    this.stop();

    const sessionId = ++this.currentSessionId;
    const safeSrc = this.normalizeSrc(options.src);
    this.ensureAudioSessionPlayback();

    // 1. Tentar via Web Audio API se o AudioContext estiver disponível
    if (this.audioCtx && typeof fetch !== 'undefined') {
      try {
        if (this.audioCtx.state === 'suspended') {
          await this.audioCtx.resume();
        }

        if (this.audioCtx.state === 'running') {
          let buffer = this.bufferCache.get(safeSrc);
          if (!buffer) {
            const resp = await fetch(safeSrc);
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const arrayBuf = await resp.arrayBuffer();
            buffer = await this.decodeAudio(this.audioCtx, arrayBuf);
            this.bufferCache.set(safeSrc, buffer);
          }

          if (sessionId !== this.currentSessionId) return;

          const source = this.audioCtx.createBufferSource();
          source.buffer = buffer;

          if (!this.gainNode) {
            this.gainNode = this.audioCtx.createGain();
            this.gainNode.connect(this.audioCtx.destination);
          }
          this.gainNode.gain.setValueAtTime(this.isMuted ? 0 : this.volume, this.audioCtx.currentTime);
          source.connect(this.gainNode);

          this.currentSource = source;

          source.onended = () => {
            if (sessionId !== this.currentSessionId) return;
            this.currentSource = null;
            options.onEnded?.();
          };

          options.onStart?.();
          source.start(0);
          return;
        }
      } catch (webAudioErr) {
        console.warn('Web Audio API não executou o buffer, utilizando fallback HTML5:', webAudioErr);
        if (sessionId !== this.currentSessionId) return;
      }
    }

    // 2. Fallback para HTMLAudioElement (compatibilidade universal, mobile e Vitest)
    return new Promise((resolve) => {
      const audio = new Audio(safeSrc);
      this.currentAudio = audio;
      audio.volume = this.isMuted ? 0 : this.volume;
      audio.preload = 'auto';
      if (typeof audio.setAttribute === 'function') {
        audio.setAttribute('playsinline', 'true');
        audio.setAttribute('webkit-playsinline', 'true');
      }

      let started = false;

      const handleStart = () => {
        if (sessionId !== this.currentSessionId) return;
        if (!started) {
          started = true;
          options.onStart?.();
        }
      };

      const handleEnded = () => {
        if (sessionId !== this.currentSessionId) return;
        this.cleanup(audio);
        options.onEnded?.();
        resolve();
      };

      const handleError = (err: Error) => {
        if (sessionId !== this.currentSessionId) return;
        this.cleanup(audio);
        options.onError?.(err);
        resolve();
      };

      const errorListener = () => {
        const mediaError = audio.error;
        const msg = mediaError
          ? `MediaError code ${mediaError.code}: ${mediaError.message || 'desconhecido'}`
          : `Falha ao reproduzir áudio: ${safeSrc}`;
        handleError(new Error(msg));
      };

      audio.addEventListener('playing', handleStart, { once: true });
      audio.addEventListener('ended', handleEnded, { once: true });
      audio.addEventListener('error', errorListener, { once: true });

      this.currentCleanups = () => {
        audio.removeEventListener('playing', handleStart);
        audio.removeEventListener('ended', handleEnded);
        audio.removeEventListener('error', errorListener);
      };

      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise.catch((err) => {
          if (sessionId !== this.currentSessionId) return;
          if (
            err &&
            (err.name === 'AbortError' ||
              err.message?.includes('interrupted') ||
              err.message?.includes('pause'))
          ) {
            return;
          }
          handleError(err instanceof Error ? err : new Error(String(err)));
        });
      }
    });
  }

  private cleanup(audio: HTMLAudioElement): void {
    if (this.currentCleanups) {
      this.currentCleanups();
      this.currentCleanups = null;
    }
    if (this.currentAudio === audio) {
      this.currentAudio = null;
    }
  }

  public pause(): void {
    if (this.audioCtx && this.audioCtx.state === 'running') {
      this.audioCtx.suspend();
    }
    if (this.currentAudio && !this.currentAudio.paused) {
      this.currentAudio.pause();
    }
    if (this.sharedAudio && !this.sharedAudio.paused) {
      this.sharedAudio.pause();
    }
  }

  public resume(): Promise<void> | void {
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      return this.audioCtx.resume();
    }
    if (this.currentAudio && this.currentAudio.paused) {
      return this.currentAudio.play().catch((e) => {
        console.warn('Erro ao retomar áudio:', e);
      });
    }
    if (this.sharedAudio && this.sharedAudio.paused) {
      return this.sharedAudio.play().catch((e) => {
        console.warn('Erro ao retomar sharedAudio:', e);
      });
    }
  }

  public stop(): void {
    this.currentSessionId++;

    if (this.currentCleanups) {
      this.currentCleanups();
      this.currentCleanups = null;
    }

    if (this.currentSource) {
      try {
        this.currentSource.stop(0);
        this.currentSource.disconnect();
      } catch {
        // Ignora
      }
      this.currentSource = null;
    }

    if (this.currentAudio) {
      const audio = this.currentAudio;
      this.currentAudio = null;
      try {
        audio.pause();
        audio.currentTime = 0;
        audio.removeAttribute('src');
        audio.load();
      } catch {
        // Ignora
      }
    }

    if (this.sharedAudio) {
      try {
        this.sharedAudio.pause();
        this.sharedAudio.currentTime = 0;
      } catch {
        // Ignora
      }
    }
  }

  public isPlaying(): boolean {
    return !!this.currentSource || (!!this.currentAudio && !this.currentAudio.paused);
  }

  /**
   * Som de teste de alto impacto:
   * 1. Tenta reproduzir uma fala real do jogo (/audio/inicio/abertura_valendo.wav)
   * 2. Fallback para acorde harmônico sintetizado claro e audível (85% volume, onda triangular)
   */
  public async playTestChime(): Promise<void> {
    this.stop();
    this.ensureAudioSessionPlayback();

    // 1. Tenta tocar o áudio real de abertura do jogo
    try {
      let started = false;
      await new Promise<void>((resolve, reject) => {
        this.play({
          src: '/audio/inicio/abertura_valendo.wav',
          onStart: () => {
            started = true;
          },
          onEnded: () => {
            resolve();
          },
          onError: (err) => {
            if (!started) reject(err);
            else resolve();
          },
        });
      });
      return;
    } catch {
      // Continua para o sintetizador caso o arquivo não seja encontrado
    }

    // 2. Sintetizador harmônico limpo e bem audível
    const AudioContextClass =
      typeof window !== 'undefined'
        ? window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
        : undefined;

    if (!this.audioCtx && AudioContextClass) {
      this.audioCtx = new AudioContextClass();
    }

    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume();
    }

    if (!this.audioCtx) return;

    const ctx = this.audioCtx;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6 (Acorde Maior)
    const now = ctx.currentTime;
    const effectiveVol = this.isMuted ? 0 : this.volume;

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.12);

      gain.gain.setValueAtTime(0, now + idx * 0.12);
      gain.gain.linearRampToValueAtTime(0.85 * effectiveVol, now + idx * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.12 + 0.35);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.38);
    });

    return new Promise((res) => setTimeout(res, 650));
  }
}

export const globalAudioService = new AudioService();

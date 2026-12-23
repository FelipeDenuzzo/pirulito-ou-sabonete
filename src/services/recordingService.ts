import { RECORDING_CONFIG } from '../config/gameConfig';
import type { RecordingError, RecordingResult, RecordingStatus } from '../types/recording';
import { globalAudioService } from './audioService';

export class RecordingService {
  private mediaStream: MediaStream | null = null;
  private streamToRecord: MediaStream | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private startTime: number = 0;
  private totalPausedDuration: number = 0;
  private pauseStartTime: number = 0;
  private status: RecordingStatus = 'idle';
  private selectedMimeType: string = '';
  private fileExtension: string = 'webm';
  private hasAudioTrack: boolean = false;

  private onStatusChange?: (status: RecordingStatus) => void;
  private onError?: (error: RecordingError) => void;

  constructor(callbacks?: {
    onStatusChange?: (status: RecordingStatus) => void;
    onError?: (error: RecordingError) => void;
  }) {
    this.onStatusChange = callbacks?.onStatusChange;
    this.onError = callbacks?.onError;
  }

  public setCallbacks(callbacks: {
    onStatusChange?: (status: RecordingStatus) => void;
    onError?: (error: RecordingError) => void;
  }): void {
    this.onStatusChange = callbacks.onStatusChange;
    this.onError = callbacks.onError;
  }

  private setStatus(newStatus: RecordingStatus): void {
    this.status = newStatus;
    this.onStatusChange?.(newStatus);
  }

  public getStatus(): RecordingStatus {
    return this.status;
  }

  public getStream(): MediaStream | null {
    return this.mediaStream;
  }

  public getHasAudioTrack(): boolean {
    return this.hasAudioTrack;
  }

  public getFileExtension(): string {
    return this.fileExtension;
  }

  public static isSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      !!navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function' &&
      typeof window.MediaRecorder === 'function'
    );
  }

  public static getBestMimeType(): { mimeType: string; extension: string } {
    if (typeof window === 'undefined' || typeof window.MediaRecorder === 'undefined') {
      return { mimeType: 'video/mp4', extension: 'mp4' };
    }

    const candidateTypes = [
      { mime: 'video/mp4;codecs=avc1,mp4a.40.2', ext: 'mp4' },
      { mime: 'video/mp4', ext: 'mp4' },
      { mime: 'video/webm;codecs=vp9,opus', ext: 'webm' },
      { mime: 'video/webm;codecs=vp8,opus', ext: 'webm' },
      { mime: 'video/webm', ext: 'webm' },
    ];

    for (const candidate of candidateTypes) {
      if (MediaRecorder.isTypeSupported(candidate.mime)) {
        return { mimeType: candidate.mime, extension: candidate.ext };
      }
    }

    return { mimeType: '', extension: 'mp4' };
  }

  public async requestPermissions(): Promise<{
    hasVideo: boolean;
    hasAudio: boolean;
    micErrorReason?: string;
  }> {
    this.setStatus('requesting_permission');
    this.recordedChunks = [];

    // Libera a sessão de áudio do iOS WebKit (sai de 'playback' exclusivo de saída)
    // ANTES de chamar getUserMedia({ audio: true })
    globalAudioService.prepareForMicrophoneCapture();

    // Limpa eventual stream anterior antes de pedir novamente
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignora
        }
      });
      this.mediaStream = null;
    }

    let lastAudioErr: unknown = null;

    // Tentativa 1: Vídeo + Áudio com filtros de eco/ruído
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: RECORDING_CONFIG.videoWidth },
          height: { ideal: RECORDING_CONFIG.videoHeight },
        },
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      this.mediaStream = stream;
      this.hasAudioTrack = stream.getAudioTracks().length > 0;
      this.setStatus('ready_preview');
      return { hasVideo: true, hasAudio: this.hasAudioTrack };
    } catch (err: unknown) {
      lastAudioErr = err;
      console.warn('Tentativa 1 (vídeo + áudio com constraints) falhou. Tentando áudio simples...', err);
    }

    // Tentativa 2: Vídeo + Áudio simples (evita OverconstrainedError no Chrome mobile)
    try {
      const simpleStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
        audio: true,
      });

      this.mediaStream = simpleStream;
      this.hasAudioTrack = simpleStream.getAudioTracks().length > 0;
      this.setStatus('ready_preview');
      return { hasVideo: true, hasAudio: this.hasAudioTrack };
    } catch (err2: unknown) {
      lastAudioErr = err2;
      console.warn('Tentativa 2 (vídeo + áudio simples) falhou. Tentando apenas vídeo...', err2);
    }

    // Tentativa 3: Fallback apenas vídeo (preserva o motivo do erro do microfone)
    try {
      const videoOnlyStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
        audio: false,
      });

      this.mediaStream = videoOnlyStream;
      this.hasAudioTrack = false;
      this.setStatus('ready_preview');

      const errName = lastAudioErr instanceof Error ? lastAudioErr.name : '';
      const micErrorReason =
        errName === 'NotAllowedError' || errName === 'PermissionDeniedError'
          ? 'Permissão de microfone bloqueada no Chrome. Toque no cadeado/ícone ao lado do endereço do site e libere o Microfone.'
          : errName === 'NotReadableError'
            ? 'O microfone está em uso por outro aplicativo.'
            : `O navegador não liberou o microfone${errName ? ` (${errName})` : ''}. Verifique as permissões do navegador para este site.`;

      return { hasVideo: true, hasAudio: false, micErrorReason };
    } catch (videoErr: unknown) {
      console.warn('Erro ao obter apenas vídeo:', videoErr);
      const errorObj: RecordingError = {
        code: 'PERMISSION_DENIED',
        message: 'Permissão para usar a câmera foi negada ou dispositivo indisponível.',
        cameraDenied: true,
        micDenied: true,
      };
      this.setStatus('error');
      this.onError?.(errorObj);
      throw errorObj;
    }
  }

  public startRecording(): void {
    if (!this.mediaStream) {
      const err: RecordingError = {
        code: 'MEDIA_NOT_SUPPORTED',
        message: 'Nenhum fluxo de vídeo ativo para gravação.',
      };
      this.setStatus('error');
      this.onError?.(err);
      return;
    }

    try {
      const { mimeType, extension } = RecordingService.getBestMimeType();
      this.selectedMimeType = mimeType;
      this.fileExtension = extension;

      const options: MediaRecorderOptions = {
        videoBitsPerSecond: RECORDING_CONFIG.videoBitsPerSecond,
        audioBitsPerSecond: RECORDING_CONFIG.audioBitsPerSecond,
      };
      if (mimeType) {
        options.mimeType = mimeType;
      }

      // Mixa áudio do jogo (Web Audio) + microfone ambiente em uma única faixa de áudio
      const mixedAudioTrack = globalAudioService.attachMicrophoneForRecording(this.mediaStream);
      const videoTracks = this.mediaStream.getVideoTracks();
      const audioTracks = mixedAudioTrack
        ? [mixedAudioTrack]
        : this.mediaStream.getAudioTracks();

      const streamToRecord = new MediaStream([...videoTracks, ...audioTracks]);
      this.streamToRecord = streamToRecord;
      this.mediaRecorder = new MediaRecorder(streamToRecord, options);
      this.recordedChunks = [];
      this.totalPausedDuration = 0;
      this.startTime = Date.now();

      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          this.recordedChunks.push(event.data);
        }
      };

      this.mediaRecorder.onerror = (event) => {
        console.error('MediaRecorder error:', event);
        const err: RecordingError = {
          code: 'RECORDER_ERROR',
          message: 'Ocorreu um erro no gravador de mídia durante a partida.',
        };
        this.setStatus('error');
        this.onError?.(err);
      };

      this.mediaRecorder.start(RECORDING_CONFIG.timesliceMs);
      this.setStatus('recording');
    } catch (err: unknown) {
      console.error('Erro ao iniciar MediaRecorder:', err);
      const errorObj: RecordingError = {
        code: 'RECORDER_ERROR',
        message: 'Falha ao iniciar gravador no navegador.',
      };
      this.setStatus('error');
      this.onError?.(errorObj);
    }
  }

  public pauseRecording(): void {
    if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
      try {
        this.mediaRecorder.pause();
        this.pauseStartTime = Date.now();
        this.setStatus('paused');
      } catch (err) {
        console.warn('Erro ao pausar gravação:', err);
      }
    }
  }

  public resumeRecording(): void {
    if (this.mediaRecorder && this.mediaRecorder.state === 'paused') {
      try {
        this.mediaRecorder.resume();
        if (this.pauseStartTime > 0) {
          this.totalPausedDuration += Date.now() - this.pauseStartTime;
          this.pauseStartTime = 0;
        }
        this.setStatus('recording');
      } catch (err) {
        console.warn('Erro ao retomar gravação:', err);
      }
    }
  }

  public stopRecording(): Promise<RecordingResult | null> {
    return new Promise((resolve) => {
      if (!this.mediaRecorder || this.mediaRecorder.state === 'inactive') {
        this.cleanupStream();
        resolve(null);
        return;
      }

      let isDone = false;
      const finalize = (result: RecordingResult | null) => {
        if (isDone) return;
        isDone = true;
        this.cleanupStream();
        resolve(result);
      };

      // Timeout de segurança: no iOS Safari / WebKit ou Android, se onstop demorar mais de 1.8s
      // garantimos que o hardware (câmera/mic) é desligado e o fluxo encerra sem travar o jogo
      const safetyTimeout = setTimeout(() => {
        console.warn('stopRecording: timeout de segurança atingido. Desligando câmera e microfone imediatamente.');
        finalize(null);
      }, 1800);

      this.mediaRecorder.onstop = () => {
        clearTimeout(safetyTimeout);
        try {
          const finalType = this.selectedMimeType || this.mediaRecorder?.mimeType || 'video/webm';
          const blob = new Blob(this.recordedChunks, { type: finalType });
          const url = URL.createObjectURL(blob);
          const effectiveDurationMs = Math.max(0, Date.now() - this.startTime - this.totalPausedDuration);

          const result: RecordingResult = {
            blob,
            url,
            mimeType: finalType,
            durationMs: effectiveDurationMs,
            sizeBytes: blob.size,
            createdAt: new Date().toISOString(),
            extension: this.fileExtension,
          };

          finalize(result);
        } catch (e) {
          console.error('Erro ao montar blob de gravação:', e);
          finalize(null);
        }
      };

      try {
        // Se estiver pausado, retoma antes de parar para contornar bug do WebKit no iOS
        if (this.mediaRecorder.state === 'paused') {
          try {
            this.mediaRecorder.resume();
          } catch {
            // Ignora
          }
        }

        // Tenta solicitar descarregamento dos dados residuais
        if (this.mediaRecorder.state === 'recording') {
          try {
            this.mediaRecorder.requestData();
          } catch {
            // Ignora
          }
        }

        this.mediaRecorder.stop();
      } catch (stopErr) {
        console.warn('Erro ao chamar stop() no MediaRecorder:', stopErr);
        clearTimeout(safetyTimeout);
        finalize(null);
      }
    });
  }

  public cleanupStream(): void {
    // 1. Desconecta o nó de áudio Web Audio e para trilhas do destination
    try {
      globalAudioService.detachMicrophoneForRecording();
    } catch (e) {
      console.warn('Erro ao desconectar microfone em audioService:', e);
    }

    // 2. Para e anula todas as faixas do stream gravado (incluindo áudio misto)
    if (this.streamToRecord) {
      try {
        this.streamToRecord.getTracks().forEach((track) => {
          try {
            track.stop();
          } catch {
            // Ignora
          }
        });
      } catch {
        // Ignora
      }
      this.streamToRecord = null;
    }

    // 3. Para e anula todas as faixas do stream de hardware (câmera e microfone do aparelho)
    if (this.mediaStream) {
      try {
        this.mediaStream.getTracks().forEach((track) => {
          try {
            track.stop();
          } catch {
            // Ignora
          }
        });
      } catch {
        // Ignora
      }
      this.mediaStream = null;
    }

    this.setStatus('stopped');
  }

  public discard(): void {
    this.cleanupStream();
    this.recordedChunks = [];
    this.mediaRecorder = null;
    this.setStatus('idle');
  }
}

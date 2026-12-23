import React, { useEffect, useRef, useState } from 'react';
import { RecordingService } from '../services/recordingService';
import { globalAudioService } from '../services/audioService';
import { VideoCameraIcon } from './icons/Icons';

interface FramingScreenProps {
  recordingService: RecordingService;
  onFramingReady: () => void;
  onPlayWithoutRecording: () => void;
  onBack: () => void;
}

export const FramingScreen: React.FC<FramingScreenProps> = ({
  recordingService,
  onFramingReady,
  onPlayWithoutRecording,
  onBack,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null);
  const [isRequesting, setIsRequesting] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hasAudioTrack, setHasAudioTrack] = useState<boolean>(true);
  const [micErrorReason, setMicErrorReason] = useState<string | null>(null);

  const initPreview = async () => {
    setIsRequesting(true);
    setErrorMsg(null);
    setMicErrorReason(null);
    try {
      if (typeof window !== 'undefined' && !window.isSecureContext) {
        throw new Error('SECURE_CONTEXT_REQUIRED');
      }

      const { hasAudio, micErrorReason: reason } = await recordingService.requestPermissions();
      setHasAudioTrack(hasAudio);
      setMicErrorReason(reason ?? null);

      const stream = recordingService.getStream();
      setPreviewStream(stream);
    } catch (err: unknown) {
      console.warn('Erro ao solicitar câmera:', err);
      if (
        (err instanceof Error && err.message === 'SECURE_CONTEXT_REQUIRED') ||
        (typeof window !== 'undefined' && !window.isSecureContext)
      ) {
        setErrorMsg(
          'No iPhone/Android, a câmera exige conexão segura (HTTPS). Acesse pelo link com "https://" ou jogue sem gravação.'
        );
      } else {
        setErrorMsg(
          'Acesso à câmera frontal foi negado ou não está disponível. Você ainda pode jogar normalmente sem gravar.'
        );
      }
    } finally {
      setIsRequesting(false);
    }
  };

  useEffect(() => {
    initPreview();

    return () => {
      // NÃO matar as tracks aqui se formos gravar! O serviço mantém o stream ativo.
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };
  }, [recordingService]);

  // Conecta o stream ao elemento <video> assim que ele estiver montado na tela
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || !previewStream || isRequesting) return;

    videoEl.srcObject = previewStream;
    videoEl.play().catch((err) => {
      console.warn('Não foi possível iniciar reprodução automática da prévia:', err);
    });
  }, [previewStream, isRequesting]);

  const handleBack = () => {
    recordingService.cleanupStream();
    onBack();
  };

  const handleConfirmReady = () => {
    globalAudioService.unlock();
    onFramingReady();
  };

  const handleCancelAndPlayWithoutRecording = () => {
    globalAudioService.unlock();
    recordingService.cleanupStream();
    onPlayWithoutRecording();
  };

  return (
    <div className="screen-container framing-screen">
      <header className="screen-header">
        <h1 className="screen-title">Enquadramento da Câmera</h1>
        <p className="screen-description">
          Posicione o celular apoiado em um local estável onde todos os participantes fiquem visíveis.
        </p>
      </header>

      {/* Área da Prévia */}
      <div className="framing-preview-box">
        {isRequesting ? (
          <div className="preview-loading">
            <span className="spinner-large" aria-hidden="true" />
            <p>Solicitando acesso à câmera frontal...</p>
          </div>
        ) : errorMsg ? (
          <div className="preview-error-box" role="alert">
            <p className="preview-error-title">⚠️ Não foi possível abrir a câmera</p>
            <p className="preview-error-desc">{errorMsg}</p>
            <div className="preview-error-actions" style={{ display: 'flex', gap: '10px', justifyContent: 'center', marginTop: '12px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={initPreview}
              >
                Tentar Novamente
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleCancelAndPlayWithoutRecording}
              >
                Jogar Sem Gravação
              </button>
            </div>
          </div>
        ) : (
          <div className="video-viewport">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="camera-video-element"
            />
            <div className="preview-status-pill">
              <span className="pill-dot" />
              Prévia — ainda não está gravando
            </div>

            <div className="framing-grid-overlay" aria-hidden="true">
              <div className="grid-line grid-line-h1" />
              <div className="grid-line grid-line-h2" />
              <div className="grid-line grid-line-v1" />
              <div className="grid-line grid-line-v2" />
            </div>
          </div>
        )}
      </div>

      {/* Dicas e Avisos importantes */}
      {!errorMsg && (
        <div className="framing-advisories">
          <div className="advisory-item">
            <span className="advisory-icon">📐</span>
            <p>
              <strong>Orientação:</strong> Escolha se prefere o celular em pé (retrato) ou deitado (paisagem) agora antes de começar.
            </p>
          </div>
          {!hasAudioTrack && (
            <div className="advisory-item text-warning">
              <span className="advisory-icon">🔇</span>
              <div>
                <p>
                  <strong>Microfone desativado:</strong>{' '}
                  {micErrorReason || 'O vídeo será gravado apenas com o áudio do jogo.'}
                </p>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={initPreview}
                  style={{ marginTop: '8px', padding: '6px 12px', fontSize: '0.85rem' }}
                >
                  🎙️ Tentar Ativar Microfone
                </button>
              </div>
            </div>
          )}
          <div className="advisory-item">
            <span className="advisory-icon">🎙️</span>
            <p>
              <strong>Áudio do vídeo:</strong> A gravação usa o microfone do aparelho para captar as risadas do grupo e a voz do jogo pelo alto-falante, sem eco ou duplicação.
            </p>
          </div>
        </div>
      )}

      {/* Ações */}
      <div className="screen-actions">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={handleBack}
        >
          Voltar
        </button>

        {!errorMsg && (
          <>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={handleCancelAndPlayWithoutRecording}
            >
              Jogar Sem Gravar
            </button>
            <button
              type="button"
              className="btn btn-primary btn-large"
              onClick={handleConfirmReady}
              disabled={isRequesting}
            >
              <VideoCameraIcon size={20} />
              Enquadramento Pronto
            </button>
          </>
        )}
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import type { RecordingResult } from '../types/recording';
import { ConfirmModal } from './ConfirmModal';

interface ResultScreenProps {
  totalCommandsCount: number;
  durationMinutes: number;
  recordingResult: RecordingResult | null;
  onPlayAgain: () => void;
  onDiscardRecording: () => void;
}

export const ResultScreen: React.FC<ResultScreenProps> = ({
  totalCommandsCount,
  durationMinutes,
  recordingResult,
  onPlayAgain,
  onDiscardRecording,
}) => {
  const [showDiscardModal, setShowDiscardModal] = useState<boolean>(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleSaveToGalleryOrDownload = async () => {
    if (!recordingResult) return;
    setShareFeedback(null);

    const dateFormatted = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const fileName = `pirulito-ou-sabonete-partida-${dateFormatted}.${recordingResult.extension}`;

    // 1. No celular (iOS Safari e Android), usa a Web Share API de arquivos
    // Isso abre o menu nativo do sistema onde a opção "Salvar Vídeo" grava diretamente no Rolo da Câmera / Galeria de Fotos
    if (typeof navigator !== 'undefined' && typeof navigator.canShare === 'function') {
      try {
        const file = new File(
          [recordingResult.blob],
          fileName,
          { type: recordingResult.mimeType || 'video/mp4' }
        );

        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: 'Salvar Vídeo na Galeria',
            text: 'Gravação da partida do jogo Pirulito ou Sabonete!',
          });
          setShareFeedback('✅ No menu aberto pelo celular, toque em "Salvar Vídeo" para gravar direto no Fotos / Galeria!');
          return;
        }
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
        console.warn('Tentativa de compartilhamento falhou, usando download tradicional:', err);
      }
    }

    // 2. Fallback de download tradicional para computadores
    const a = document.createElement('a');
    a.href = recordingResult.url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setShareFeedback('💾 Download do vídeo iniciado!');
  };

  const handleShare = async () => {
    if (!recordingResult) return;
    setShareFeedback(null);

    const dateFormatted = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const fileName = `pirulito-ou-sabonete-${dateFormatted}.${recordingResult.extension}`;

    try {
      const file = new File(
        [recordingResult.blob],
        fileName,
        { type: recordingResult.mimeType || 'video/mp4' }
      );

      if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: 'Pirulito ou Sabonete — Gravação da Partida',
          text: 'Vejam só as reações do nosso grupo no jogo Pirulito ou Sabonete!',
        });
      } else if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({
          title: 'Pirulito ou Sabonete',
          text: 'Jogamos Pirulito ou Sabonete! Salvei o vídeo da partida no meu aparelho.',
        });
      } else {
        setShareFeedback('O compartilhamento direto não é suportado pelo seu navegador. Use o botão Salvar na Galeria.');
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name !== 'AbortError') {
        console.warn('Erro ao compartilhar:', err);
        setShareFeedback('Não foi possível abrir o menu de compartilhamento.');
      }
    }
  };

  return (
    <div className="screen-container result-screen">
      <header className="screen-header">
        <div className="result-hero-badge" aria-hidden="true">🎉</div>
        <h1 className="screen-title-giant">Fim de Jogo!</h1>
        <p className="screen-description">
          Partida concluída com sucesso! Quantas lambidas e cheiradas foram trocadas?
        </p>
      </header>

      <div className="result-stats-card">
        <div className="stat-block">
          <span className="stat-value">{totalCommandsCount}</span>
          <span className="stat-label">Comandos Falados</span>
        </div>
        <div className="stat-divider" />
        <div className="stat-block">
          <span className="stat-value">{durationMinutes} min</span>
          <span className="stat-label">Tempo Previsto</span>
        </div>
      </div>

      {recordingResult ? (
        <section className="recorded-video-section" aria-label="Vídeo gravado da partida">
          <div className="recording-stopped-badge" role="status">
            <span className="badge-stop-icon">⏹️</span>
            <span>Gravação finalizada — Câmera e microfone desligados</span>
          </div>

          <h2 className="section-title">📹 Gravação da Partida</h2>
          <div className="video-player-container">
            <video
              src={recordingResult.url}
              controls
              playsInline
              className="result-video-element"
            />
          </div>

          <div className="video-meta-info">
            <span>Tamanho: {formatFileSize(recordingResult.sizeBytes)}</span>
            <span>Formato: .{recordingResult.extension}</span>
          </div>

          {shareFeedback && (
            <div className="info-banner">{shareFeedback}</div>
          )}

          <div className="video-actions-grid">
            <button
              type="button"
              className="btn btn-primary btn-large download-video-btn"
              onClick={handleSaveToGalleryOrDownload}
            >
              📲 Salvar na Galeria
            </button>

            {typeof navigator !== 'undefined' && 'share' in navigator && (
              <button
                type="button"
                className="btn btn-secondary share-video-btn"
                onClick={handleShare}
              >
                📤 Compartilhar
              </button>
            )}

            <button
              type="button"
              className="btn btn-ghost discard-video-btn"
              onClick={() => setShowDiscardModal(true)}
            >
              🗑️ Descartar Vídeo
            </button>
          </div>
        </section>
      ) : (
        <div className="no-recording-card">
          <p>Nenhuma gravação de vídeo foi gerada para esta partida.</p>
          <p style={{ fontSize: '0.85rem', color: '#94A3B8', marginTop: '6px' }}>
            ⏹️ Câmera e microfone estão desligados no aparelho.
          </p>
        </div>
      )}

      <div className="screen-actions result-actions">
        <button
          type="button"
          className="btn btn-primary btn-large play-again-btn"
          onClick={onPlayAgain}
        >
          🔄 Jogar Outra Partida
        </button>
      </div>

      <ConfirmModal
        isOpen={showDiscardModal}
        title="Descartar gravação e voltar?"
        message="O arquivo do vídeo gravado será apagado permanentemente e você retornará à tela de início."
        confirmLabel="Sim, descartar e voltar"
        cancelLabel="Manter vídeo"
        isDestructive={true}
        onConfirm={() => {
          setShowDiscardModal(false);
          onDiscardRecording();
        }}
        onCancel={() => setShowDiscardModal(false)}
      />
    </div>
  );
};

import React from 'react';
import type { AudioCategoryStatus } from '../types/audio';
import { RefreshIcon } from './icons/Icons';

interface AudioMissingNoticeProps {
  categoryStatuses: AudioCategoryStatus[];
  onReload: () => void;
  isLoading: boolean;
}

export const AudioMissingNotice: React.FC<AudioMissingNoticeProps> = ({
  categoryStatuses,
  onReload,
  isLoading,
}) => {
  const mandatoryMissing = categoryStatuses.filter((c) => c.isMandatory && c.count === 0);

  return (
    <div className="audio-notice-card" role="region" aria-label="Status dos Áudios do Jogo">
      <div className="audio-notice-header">
        <div className="notice-icon-badge">📁</div>
        <div>
          <h3 className="audio-notice-title">Arquivos de Áudio Necessários</h3>
          <p className="audio-notice-desc">
            O jogo utiliza gravações de áudio produzidas previamente (ex: no Google AI Studio) e salvas na pasta pública.
          </p>
        </div>
      </div>

      {mandatoryMissing.length > 0 && (
        <div className="mandatory-missing-alert" role="alert">
          <strong>⚠️ Início bloqueado:</strong> É necessário ter pelo menos 1 áudio válido em cada um dos comandos obrigatórios para poder jogar:
          <ul className="missing-list">
            {mandatoryMissing.map((m) => (
              <li key={m.key}>
                <strong>{m.label}</strong> (pasta: <code>public/audio/comandos/{m.key}/</code>)
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="categories-grid">
        {categoryStatuses.map((cat) => {
          const isOk = cat.count > 0;
          return (
            <div
              key={cat.key}
              className={`category-chip ${isOk ? 'category-ok' : cat.isMandatory ? 'category-error' : 'category-optional'}`}
            >
              <div className="chip-header">
                <span className="chip-status-icon">{isOk ? '✅' : cat.isMandatory ? '❌' : '⚪'}</span>
                <span className="chip-title">{cat.label}</span>
              </div>
              <div className="chip-count">
                {isOk ? (
                  <span>{cat.count} áudio(s) pronto(s)</span>
                ) : cat.isMandatory ? (
                  <span className="chip-warning">Falta adicionar</span>
                ) : (
                  <span className="chip-neutral">0 áudios (opcional)</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="audio-notice-actions">
        <button
          type="button"
          className="btn btn-secondary reload-manifest-btn"
          onClick={onReload}
          disabled={isLoading}
        >
          <RefreshIcon size={18} className={isLoading ? 'spin' : ''} />
          {isLoading ? 'Verificando áudios...' : 'Recarregar Áudios'}
        </button>
      </div>
    </div>
  );
};

import React from 'react';
import type { GameSettings } from '../types/game';
import { VideoCameraIcon } from './icons/Icons';

interface ConfirmStartScreenProps {
  settings: GameSettings;
  onStart: () => void;
  onBack: () => void;
}

export const ConfirmStartScreen: React.FC<ConfirmStartScreenProps> = ({
  settings,
  onStart,
  onBack,
}) => {
  return (
    <div className="screen-container confirm-start-screen">
      <header className="screen-header">
        <h1 className="screen-title-giant">Tudo Pronto!</h1>
        <p className="screen-description">
          Jogadores em seus postos, pirulito e sabonete em mãos!
        </p>
      </header>

      <div className="match-summary-card">
        <div className="match-specs-grid">
          <div className="spec-badge">
            <span className="spec-label">Duração</span>
            <span className="spec-value">{settings.durationMinutes} min</span>
          </div>
          <div className="spec-badge">
            <span className="spec-label">Ritmo</span>
            <span className="spec-value capitalize">{settings.speed}</span>
          </div>
          <div className="spec-badge">
            <span className="spec-label">Gravação</span>
            <span className="spec-value">
              {settings.recordGame ? (
                <span className="text-red flex-center">
                  <VideoCameraIcon size={16} /> Ativada
                </span>
              ) : (
                'Desativada'
              )}
            </span>
          </div>
        </div>

        <div className="match-instructions-box">
          <p>
            <strong>Pirulito na boca. Sabonete só para cheirar.</strong>
          </p>
          <p className="subtext">
            Ouçam as ordens da voz e obedeçam com atenção!
          </p>
        </div>
      </div>

      <div className="start-cta-box">
        <p className="countdown-tip">Ao clicar em começar, haverá uma contagem de 3 segundos para todos se prepararem!</p>
        <button
          type="button"
          className="btn btn-primary btn-huge btn-pulse"
          onClick={onStart}
          aria-label="Começar o jogo agora"
        >
          COMEÇAR!
        </button>
      </div>

      <div className="screen-actions">
        <button
          type="button"
          className="btn btn-secondary back-btn"
          onClick={onBack}
        >
          Voltar às configurações
        </button>
      </div>
    </div>
  );
};

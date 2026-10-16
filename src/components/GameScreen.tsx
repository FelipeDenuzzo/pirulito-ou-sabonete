import React, { useState } from 'react';
import type {
  ActiveCommandState,
  ActiveEntertainmentState,
  ActivePreCommandState,
  GameState,
} from '../types/game';
import type { RecordingStatus } from '../types/recording';
import {
  PauseIcon,
  PlayIcon,
  SparklesIcon,
  StopIcon,
} from './icons/Icons';
import { ConfirmModal } from './ConfirmModal';

interface GameScreenProps {
  gameState: GameState;
  countdownNumber: number;
  activeCommand: ActiveCommandState | null;
  activeEntertainment: ActiveEntertainmentState | null;
  activePreCommand: ActivePreCommandState | null;
  isAudioActuallyPlaying: boolean;
  progressPercent: number;
  remainingTimeSeconds: number;
  totalCommandsCount: number;
  recordingStatus: RecordingStatus;
  isRecordingEnabled: boolean;
  runtimeError: string | null;
  pausedByBackground: boolean;
  onPause: () => void;
  onResume: () => void;
  onEndGame: () => void;
}

export const GameScreen: React.FC<GameScreenProps> = ({
  gameState,
  countdownNumber,
  activeCommand: _activeCommand,
  activeEntertainment: _activeEntertainment,
  activePreCommand: _activePreCommand,
  isAudioActuallyPlaying,
  progressPercent,
  remainingTimeSeconds,
  totalCommandsCount,
  recordingStatus,
  isRecordingEnabled,
  runtimeError,
  pausedByBackground,
  onPause,
  onResume,
  onEndGame,
}) => {
  const [showConfirmEnd, setShowConfirmEnd] = useState<boolean>(false);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const isPaused = gameState === 'pausa';
  const isCountdown = gameState === 'contagem_regressiva';
  const isInitialSpeech = gameState === 'fala_inicial';
  const isWaiting = gameState === 'espera';
  const isPreCommand = gameState === 'pre_comando';
  const isCommand = gameState === 'comando';
  const isSwapHands = gameState === 'troca_mao';
  const isEntertainment = gameState === 'entretenimento';
  const isFinalizing = gameState === 'finalizacao';

  return (
    <div className={`screen-container game-screen game-state-${gameState}`}>
      <header className="game-top-bar">
        {isRecordingEnabled && (
          <div
            className={`recording-pill recording-pill-${isFinalizing ? 'stopped' : recordingStatus}`}
            role="status"
            aria-live="polite"
          >
            {isFinalizing || recordingStatus === 'stopped' ? (
              <>
                <span className="recording-stop-icon" aria-hidden="true">⏹</span>
                <span className="recording-text">Gravação encerrada</span>
              </>
            ) : recordingStatus === 'recording' ? (
              <>
                <span className="recording-blinking-dot" aria-hidden="true" />
                <span className="recording-text">Gravando</span>
              </>
            ) : recordingStatus === 'paused' ? (
              <>
                <PauseIcon size={14} />
                <span className="recording-text">Gravação pausada</span>
              </>
            ) : recordingStatus === 'error' ? (
              <>
                <span aria-hidden="true">⚠️</span>
                <span className="recording-text">Falha na gravação</span>
              </>
            ) : null}
          </div>
        )}

        <div className="game-clock" aria-label={`Tempo restante: ${formatTime(remainingTimeSeconds)}`}>
          <span className="clock-digits">{formatTime(remainingTimeSeconds)}</span>
        </div>

        <div className="commands-count-badge" title="Comandos realizados">
          <span className="badge-label">Comandos:</span>
          <span className="badge-value">{totalCommandsCount}</span>
        </div>
      </header>

      <main className="game-stage" role="main">
        {/* 1. Contagem Regressiva */}
        {isCountdown && (
          <div className="stage-countdown" role="alert">
            <span className="countdown-number-giant">{countdownNumber}</span>
            <p className="countdown-label">PREPAREM-SE!</p>
          </div>
        )}

        {/* 2. Fala Inicial */}
        {isInitialSpeech && (
          <div className="stage-initial-speech">
            <div className="speech-wave-icon" aria-hidden="true">
              <span className="wave-bar bar-1" />
              <span className="wave-bar bar-2" />
              <span className="wave-bar bar-3" />
            </div>
            <h2 className="stage-title-medium">Atenção Jogadores!</h2>
            <p className="stage-subtitle">Ouçam a explicação...</p>
          </div>
        )}

        {/* 3. Período de Espera */}
        {isWaiting && (
          <div className="stage-waiting">
            <div className="waiting-hero-text">Preparem-se…</div>

            <div
              className="wait-progress-wrapper"
              role="progressbar"
              aria-valuenow={Math.round(progressPercent)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Progresso para a próxima ordem"
            >
              <div
                className="wait-progress-bar"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        )}

        {/* 4. Fala Pré-Comando (Frase ou Intervalo) */}
        {isPreCommand && (
          <div className="stage-pre-command">
            <div className="listen-indicator-badge pre-command-badge">
              <span className="sound-wave-dot" />
              ESCUTEM COM ATENÇÃO!
            </div>
            <div className="speech-wave-icon" aria-hidden="true" style={{ marginTop: '16px' }}>
              <span className="wave-bar bar-1" />
              <span className="wave-bar bar-2" />
              <span className="wave-bar bar-3" />
            </div>
            <h2 className="stage-title-medium" style={{ marginTop: '16px' }}>
              Vem comando aí…
            </h2>
            <p className="stage-subtitle">Não se desconcentrem dos objetos!</p>
          </div>
        )}

        {/* 5. Troca de Mão (Comando especial falado por áudio - 100% auditivo) */}
        {isSwapHands && (
          <div className="stage-swap-hands stage-audio-pure" role="alert">
            <div className="listen-indicator-badge swap-badge pulse-glow">
              <span className="sound-wave-dot active" />
              OUÇAM A ORDEM!
            </div>

            <div className="listening-visualizer" aria-hidden="true">
              <span className="vis-bar bar-1 active" />
              <span className="vis-bar bar-2 active" />
              <span className="vis-bar bar-3 active" />
              <span className="vis-bar bar-4 active" />
              <span className="vis-bar bar-5 active" />
            </div>

            <p className="stage-subtitle-listen">
              Atenção à voz do celular!
            </p>
          </div>
        )}

        {/* 6. Durante Comando Ativo (100% Auditivo - Sem nenhum texto ou pista visual) */}
        {isCommand && (
          <div className="stage-command stage-audio-pure">
            {isAudioActuallyPlaying ? (
              <div className="audio-listening-sphere">
                <div className="listen-indicator-badge pulse-glow">
                  <span className="sound-wave-dot active" />
                  ESCUTEM O COMANDO!
                </div>

                <div className="listening-visualizer" aria-hidden="true">
                  <span className="vis-bar bar-1 active" />
                  <span className="vis-bar bar-2 active" />
                  <span className="vis-bar bar-3 active" />
                  <span className="vis-bar bar-4 active" />
                  <span className="vis-bar bar-5 active" />
                </div>

                <p className="stage-subtitle-listen">
                  Obedeçam à voz imediatamente!
                </p>
              </div>
            ) : (
              <div className="loading-audio-state">
                <span className="listen-indicator-badge">Carregando áudio...</span>
              </div>
            )}
          </div>
        )}

        {/* 7. Durante Entretenimento */}
        {isEntertainment && (
          <div className="stage-entertainment">
            <div className="listen-indicator-badge entertainment-badge">
              <SparklesIcon size={18} />
              DISTRAÇÃO NO AR!
            </div>

            <div className="entertainment-display">
              <div className="entertainment-icon-bubble" aria-hidden="true">
                🎭
              </div>
              <h2 className="giant-entertainment-text">
                Escutem essa…
              </h2>
              <p className="entertainment-instruction">
                Prestem atenção e não percam o foco nos objetos!
              </p>
            </div>
          </div>
        )}

        {/* 8. Tela de Pausa */}
        {isPaused && (
          <div className="pause-overlay" role="dialog" aria-label="Partida Pausada">
            <div className="pause-content-card">
              <div className="pause-icon" aria-hidden="true">⏸</div>
              <h2 className="pause-title">Partida Pausada</h2>

              {pausedByBackground && (
                <p className="pause-background-notice">
                  A partida foi pausada automaticamente porque você saiu do aplicativo ou bloqueou a tela.
                </p>
              )}

              {runtimeError && (
                <div className="pause-error-box" role="alert">
                  ⚠️ {runtimeError}
                </div>
              )}

              <p className="pause-instruction">
                Quando todos estiverem prontos novamente, toquem no botão abaixo:
              </p>

              <button
                type="button"
                className="btn btn-primary btn-large resume-btn"
                onClick={onResume}
              >
                <PlayIcon size={24} />
                Retomar Partida
              </button>
            </div>
          </div>
        )}

        {/* 9. Finalização (Encerramento de partida e desligamento de câmera/mic) */}
        {isFinalizing && (
          <div className="stage-finalizacao" role="alert">
            <div className="finalizacao-spinner-bubble">
              <span className="spinner-large" aria-hidden="true" />
            </div>
            <h2 className="stage-title-medium" style={{ marginTop: '16px' }}>
              Finalizando partida…
            </h2>
            <p className="stage-subtitle">
              ⏹️ Gravação encerrada. Desligando câmera e microfone...
            </p>
          </div>
        )}
      </main>

      <footer className="game-bottom-bar">
        {!isPaused ? (
          <button
            type="button"
            className="btn btn-secondary game-control-btn pause-action-btn"
            onClick={onPause}
            disabled={isFinalizing}
            aria-label="Pausar partida"
          >
            <PauseIcon size={22} />
            Pausar
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary game-control-btn resume-action-btn"
            onClick={onResume}
            disabled={isFinalizing}
            aria-label="Retomar partida"
          >
            <PlayIcon size={22} />
            Retomar
          </button>
        )}

        <button
          type="button"
          className="btn btn-danger-outline game-control-btn end-action-btn"
          onClick={() => setShowConfirmEnd(true)}
          disabled={isFinalizing}
          aria-label="Encerrar partida antes do término"
        >
          <StopIcon size={20} />
          Encerrar
        </button>
      </footer>

      <ConfirmModal
        isOpen={showConfirmEnd}
        title="Encerrar partida?"
        message="Deseja realmente terminar a brincadeira agora? O tempo e a gravação serão finalizados."
        confirmLabel="Sim, encerrar"
        cancelLabel="Continuar jogando"
        isDestructive={true}
        onConfirm={() => {
          setShowConfirmEnd(false);
          onEndGame();
        }}
        onCancel={() => setShowConfirmEnd(false)}
      />
    </div>
  );
};

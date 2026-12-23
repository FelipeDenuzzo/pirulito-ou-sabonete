import React, { useState } from 'react';
import type { GameDurationMinutes, GameSettings, GameSpeed } from '../types/game';
import type { AudioCategoryStatus } from '../types/audio';
import {
  VideoCameraIcon,
  SpeakerIcon,
  SpeakerMutedIcon,
} from './icons/Icons';
import { RecordingService } from '../services/recordingService';
import { globalAudioService } from '../services/audioService';

interface ConfigScreenProps {
  settings: GameSettings;
  onUpdateSettings: (newSettings: GameSettings) => void;
  categoryStatuses?: AudioCategoryStatus[];
  onBack: () => void;
}

export const ConfigScreen: React.FC<ConfigScreenProps> = ({
  settings,
  onUpdateSettings,
  categoryStatuses,
  onBack,
}) => {
  const isRecordingSupported = RecordingService.isSupported();

  // Estado de áudio e volume
  const [volume, setVolume] = useState<number>(globalAudioService.getVolume());
  const [isMuted, setIsMuted] = useState<boolean>(globalAudioService.getIsMuted());
  const [isTesting, setIsTesting] = useState<boolean>(false);
  const [hasTestedAudio, setHasTestedAudio] = useState<boolean>(false);
  const [testError, setTestError] = useState<string | null>(null);

  const handleDurationChange = (duration: GameDurationMinutes) => {
    onUpdateSettings({ ...settings, durationMinutes: duration });
  };

  const handleSpeedChange = (speed: GameSpeed) => {
    onUpdateSettings({ ...settings, speed });
  };

  const handleToggleRecord = () => {
    if (!isRecordingSupported) return;
    onUpdateSettings({ ...settings, recordGame: !settings.recordGame });
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    globalAudioService.setVolume(val);
    if (isMuted && val > 0) {
      setIsMuted(false);
    }
  };

  const handleToggleMute = () => {
    const nextMuted = globalAudioService.toggleMute();
    setIsMuted(nextMuted);
  };

  const handleTestAudio = async () => {
    setIsTesting(true);
    setTestError(null);
    try {
      await globalAudioService.unlock();
      await globalAudioService.playTestChime();
      setHasTestedAudio(true);
    } catch (err) {
      console.warn('Erro ao testar áudio:', err);
      setTestError('O som falhou ou foi bloqueado pelo navegador. Toque na tela para liberar.');
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <div className="screen-container config-screen">
      <header className="screen-header">
        <h1 className="screen-title">Configurações</h1>
        <p className="screen-description">
          Ajuste o tempo da partida, ritmo dos comandos, volume e gravação.
        </p>
      </header>

      <div className="config-form">
        {/* 1. Duração da Partida */}
        <div className="config-section">
          <label className="config-label">Duração da Partida</label>
          <div className="segmented-control" role="group" aria-label="Duração da partida">
            {([1, 2, 3, 5] as GameDurationMinutes[]).map((dur) => (
              <button
                key={dur}
                type="button"
                className={`segment-btn ${settings.durationMinutes === dur ? 'active' : ''}`}
                onClick={() => handleDurationChange(dur)}
              >
                {dur} {dur === 1 ? 'minuto' : 'minutos'}
              </button>
            ))}
          </div>
        </div>

        {/* 2. Ritmo dos Comandos */}
        <div className="config-section">
          <label className="config-label">Ritmo dos Comandos</label>
          <div className="segmented-control" role="group" aria-label="Ritmo dos comandos">
            {(
              [
                { id: 'tranquilo', label: 'Tranquilo', desc: '0,7 a 1,2 seg' },
                { id: 'normal', label: 'Normal', desc: '0,3 a 0,7 seg' },
                { id: 'rapido', label: 'Rápido', desc: '0,15 a 0,35 seg' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                className={`segment-btn segment-btn-detailed ${settings.speed === item.id ? 'active' : ''}`}
                onClick={() => handleSpeedChange(item.id)}
              >
                <span className="segment-main-text">{item.label}</span>
                <span className="segment-sub-text">{item.desc}</span>
              </button>
            ))}
          </div>
        </div>

        {/* 3. Teste de Som e Volume do Aplicativo */}
        <div className="config-section">
          <label className="config-label">Áudio e Volume do Jogo</label>

          <div className="audio-card" style={{ marginTop: '8px' }}>
            <div className="volume-control-box">
              <div className="volume-header">
                <span className="volume-label">Volume do Aplicativo:</span>
                <button
                  type="button"
                  className="btn-icon mute-toggle-btn"
                  onClick={handleToggleMute}
                  title={isMuted ? 'Desmutar' : 'Mutar'}
                  aria-label={isMuted ? 'Desmutar som do aplicativo' : 'Mutar som do aplicativo'}
                >
                  {isMuted ? <SpeakerMutedIcon size={22} /> : <SpeakerIcon size={22} />}
                </button>
                <span className="volume-percent">{isMuted ? 'Mudo' : `${Math.round(volume * 100)}%`}</span>
              </div>

              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={isMuted ? 0 : volume}
                onChange={handleVolumeChange}
                className="volume-slider"
                aria-label="Controle de volume do aplicativo"
              />
            </div>

            <button
              type="button"
              className="btn btn-secondary btn-large test-audio-btn"
              onClick={handleTestAudio}
              disabled={isTesting}
              style={{ marginTop: '14px', width: '100%' }}
            >
              {isTesting ? 'Tocando som de teste...' : '🔊 Testar Áudio do Aplicativo'}
            </button>

            {testError && (
              <div className="error-badge" role="alert" style={{ marginTop: '10px' }}>
                {testError}
              </div>
            )}

            {hasTestedAudio && !testError && (
              <div className="success-badge" role="status" style={{ marginTop: '10px' }}>
                ✨ Som reproduzido com sucesso!
              </div>
            )}

            <div className="device-volume-tip" style={{ marginTop: '12px' }}>
              <p>
                ℹ️ <strong>Atenção:</strong> O volume dos alto-falantes do aparelho deve estar alto e o celular <strong>não pode estar no modo silencioso / não perturbe</strong>.
              </p>
            </div>
          </div>
        </div>

        {/* 4. Gravação de Vídeo */}
        <div className="config-section">
          <label className="config-label">Gravação de Vídeo (Opcional)</label>

          {isRecordingSupported ? (
            <div className="record-toggle-box">
              <label className="switch-row">
                <span className="switch-text">
                  <VideoCameraIcon size={22} className="switch-icon text-red" />
                  Gravar a partida pela câmera frontal
                </span>
                <input
                  type="checkbox"
                  checked={settings.recordGame}
                  onChange={handleToggleRecord}
                  className="custom-switch"
                />
              </label>

              <div className="recording-privacy-note">
                <p>
                  📹 <strong>Privacidade Total:</strong> O vídeo é gerado localmente no aparelho para vocês baixarem ou compartilharem a diversão ao final. Nada é enviado para a internet.
                </p>
              </div>
            </div>
          ) : (
            <div className="unsupported-box">
              ⚠️ Seu navegador não possui suporte à API MediaRecorder de gravação.
            </div>
          )}
        </div>

        {/* 5. Status dos Áudios do Jogo */}
        {categoryStatuses && categoryStatuses.length > 0 && (
          <div className="config-section">
            <label className="config-label">
              Áudios da Partida ({categoryStatuses.reduce((acc, c) => acc + c.count, 0)} arquivos prontos)
            </label>
            <div className="categories-grid" style={{ marginTop: '8px' }}>
              {categoryStatuses.map((cat) => (
                <div key={cat.key} className="category-chip category-ok">
                  <div className="chip-header">
                    <span className="chip-status-icon">✅</span>
                    <span className="chip-title">{cat.label}</span>
                  </div>
                  <div className="chip-count">
                    <span>{cat.count} áudio(s) pronto(s)</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="screen-actions">
        <button
          type="button"
          className="btn btn-primary btn-large next-btn"
          onClick={onBack}
          style={{ width: '100%' }}
        >
          Salvar e Voltar ao Início
        </button>
      </div>
    </div>
  );
};

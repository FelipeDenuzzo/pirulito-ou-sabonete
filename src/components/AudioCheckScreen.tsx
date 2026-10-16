import React, { useState } from 'react';
import { globalAudioService } from '../services/audioService';
import { SpeakerIcon, SpeakerMutedIcon } from './icons/Icons';

interface AudioCheckScreenProps {
  onContinue: () => void;
  onBack: () => void;
}

export const AudioCheckScreen: React.FC<AudioCheckScreenProps> = ({
  onContinue,
  onBack,
}) => {
  const [volume, setVolume] = useState<number>(globalAudioService.getVolume());
  const [isMuted, setIsMuted] = useState<boolean>(globalAudioService.getIsMuted());
  const [isTesting, setIsTesting] = useState<boolean>(false);
  const [hasTestedAudio, setHasTestedAudio] = useState<boolean>(false);
  const [testError, setTestError] = useState<string | null>(null);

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
      await globalAudioService.playTestChime();
      setHasTestedAudio(true);
    } catch (err) {
      console.warn('Erro ao testar áudio:', err);
      setTestError('O navegador bloqueou o som ou o áudio falhou. Toque na tela novamente para liberar.');
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <div className="screen-container audio-check-screen">
      <header className="screen-header">
        <h1 className="screen-title-giant">Liguem o som!</h1>
        <p className="screen-description">
          Todas as ordens e pegadinhas da partida são <strong>faladas pelo celular</strong>.
          Coloquem o som no máximo para que todos ouçam com clareza mesmo de longe!
        </p>
      </header>

      {/* Cartão de Teste de Som */}
      <div className="audio-card">
        <div className="audio-test-icon" aria-hidden="true">
          {isMuted ? <SpeakerMutedIcon size={64} /> : <SpeakerIcon size={64} />}
        </div>

        <button
          type="button"
          className="btn btn-primary btn-large test-audio-btn"
          onClick={handleTestAudio}
          disabled={isTesting}
        >
          {isTesting ? 'Tocando som de teste...' : '🔊 Testar Áudio Agora'}
        </button>

        {testError && (
          <div className="error-badge" role="alert">
            {testError}
          </div>
        )}

        {hasTestedAudio && !testError && (
          <div className="success-badge" role="status">
            ✨ Som reproduzido com sucesso! Conseguiram ouvir bem?
          </div>
        )}

        {/* Controle de Volume do App */}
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

        {/* Alerta sincero sobre som físico do aparelho */}
        <div className="device-volume-tip">
          <p>
            ℹ️ <strong>Atenção:</strong> O aplicativo não tem acesso ao volume dos botões físicos ou à chave de modo silencioso/vibração do aparelho. Se não escutou nada, verifique se o celular não está no silencioso!
          </p>
        </div>
      </div>

      <div className="screen-actions">
        <button
          type="button"
          className="btn btn-secondary back-btn"
          onClick={onBack}
        >
          Voltar
        </button>
        <button
          type="button"
          className="btn btn-primary next-btn"
          onClick={onContinue}
        >
          {hasTestedAudio ? 'Ouvi o som, continuar' : 'Pular teste e continuar'}
        </button>
      </div>
    </div>
  );
};

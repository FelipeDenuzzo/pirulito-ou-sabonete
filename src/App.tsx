import { useState, useMemo, useCallback } from 'react';
import { useAudioManifest } from './hooks/useAudioManifest';
import { DEFAULT_SETTINGS } from './config/gameConfig';
import type { GameSettings } from './types/game';
import { RecordingService } from './services/recordingService';
import type { RecordingStatus } from './types/recording';
import { useGameLoop } from './hooks/useGameLoop';
import { globalAudioService } from './services/audioService';

import { HomeScreen } from './components/HomeScreen';
import { ConfigScreen } from './components/ConfigScreen';
import { FramingScreen } from './components/FramingScreen';
import { GameScreen } from './components/GameScreen';
import { ResultScreen } from './components/ResultScreen';

export type AppNavScreen =
  | 'home'
  | 'config'
  | 'framing'
  | 'playing'
  | 'result';

export function App() {
  const [currentScreen, setCurrentScreen] = useState<AppNavScreen>('home');
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);
  const [recordingStatus, setRecordingStatus] = useState<RecordingStatus>('idle');

  const {
    items: audioItems,
    categoryStatuses,
    hasMandatoryAudios,
  } = useAudioManifest();

  const recordingService = useMemo(() => {
    return new RecordingService({
      onStatusChange: (status) => {
        setRecordingStatus(status);
      },
      onError: (err) => {
        console.warn('Erro reportado pelo RecordingService:', err);
      },
    });
  }, []);

  const game = useGameLoop({
    settings,
    audios: audioItems,
    recordingService,
    onFinish: () => {
      setCurrentScreen('result');
    },
  });

  const handleStartGameDirectly = useCallback(() => {
    globalAudioService.unlock();
    if (audioItems.length > 0) {
      globalAudioService.preload(audioItems.map((a) => a.caminho));
    }
    if (settings.recordGame) {
      setCurrentScreen('framing');
    } else {
      setCurrentScreen('playing');
      game.startGame();
    }
  }, [audioItems, game, settings.recordGame]);

  const handleFramingReady = useCallback(() => {
    globalAudioService.unlock();
    if (audioItems.length > 0) {
      globalAudioService.preload(audioItems.map((a) => a.caminho));
    }
    setCurrentScreen('playing');
    game.startGame();
  }, [audioItems, game]);

  const handlePlayAgain = useCallback(() => {
    recordingService.cleanupStream();
    globalAudioService.stop();
    setCurrentScreen('home');
  }, [recordingService]);

  const handleDiscardRecording = useCallback(() => {
    recordingService.discard();
    globalAudioService.stop();
    setCurrentScreen('home');
  }, [recordingService]);

  return (
    <div className="app-root">
      {currentScreen === 'home' && (
        <HomeScreen
          onStartGame={handleStartGameDirectly}
          onOpenSettings={() => setCurrentScreen('config')}
          hasMandatoryAudios={hasMandatoryAudios}
          recordGame={settings.recordGame}
          onToggleRecord={() => {
            setSettings((prev) => ({ ...prev, recordGame: !prev.recordGame }));
          }}
        />
      )}

      {currentScreen === 'config' && (
        <ConfigScreen
          settings={settings}
          onUpdateSettings={setSettings}
          categoryStatuses={categoryStatuses}
          onBack={() => setCurrentScreen('home')}
        />
      )}

      {currentScreen === 'framing' && (
        <FramingScreen
          recordingService={recordingService}
          onFramingReady={handleFramingReady}
          onPlayWithoutRecording={() => {
            recordingService.cleanupStream();
            globalAudioService.unlock();
            if (audioItems.length > 0) {
              globalAudioService.preload(audioItems.map((a) => a.caminho));
            }
            setSettings((prev) => ({ ...prev, recordGame: false }));
            setCurrentScreen('playing');
            game.startGame();
          }}
          onBack={() => {
            recordingService.cleanupStream();
            setCurrentScreen('home');
          }}
        />
      )}

      {currentScreen === 'playing' && (
        <GameScreen
          gameState={game.gameState}
          countdownNumber={game.countdownNumber}
          activeCommand={game.activeCommand}
          activeEntertainment={game.activeEntertainment}
          activePreCommand={game.activePreCommand}
          isAudioActuallyPlaying={game.isAudioActuallyPlaying}
          progressPercent={game.progressPercent}
          remainingTimeSeconds={game.remainingTimeSeconds}
          totalCommandsCount={game.totalCommandsCount}
          recordingStatus={recordingStatus}
          isRecordingEnabled={settings.recordGame}
          runtimeError={game.runtimeError}
          pausedByBackground={game.pausedByBackground}
          onPause={game.pauseGame}
          onResume={game.resumeGame}
          onEndGame={game.finishGame}
        />
      )}

      {currentScreen === 'result' && (
        <ResultScreen
          totalCommandsCount={game.totalCommandsCount}
          durationMinutes={settings.durationMinutes}
          recordingResult={game.recordingResult}
          onPlayAgain={handlePlayAgain}
          onDiscardRecording={handleDiscardRecording}
        />
      )}
    </div>
  );
}

export default App;

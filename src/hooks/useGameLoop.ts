import { useState, useRef, useEffect, useCallback } from 'react';
import type { AudioItem } from '../types/audio';
import type {
  ActiveCommandState,
  ActiveEntertainmentState,
  ActivePreCommandState,
  CommandAction,
  GameSettings,
  GameState,
} from '../types/game';
import {
  calculateWaitTimeMs,
  decideHandSwapSchedule,
  pickAudioForCategory,
  pickCommandAction,
  pickCommandAudio,
  PreCommandSpeechScheduler,
} from '../core/gameEngine';
import { globalAudioService } from '../services/audioService';
import { RecordingService } from '../services/recordingService';
import type { RecordingResult } from '../types/recording';
import { wakeLockManager } from '../services/wakeLock';

export interface UseGameLoopProps {
  settings: GameSettings;
  audios: AudioItem[];
  recordingService: RecordingService;
  onFinish?: (result: RecordingResult | null) => void;
}

export function useGameLoop({
  settings,
  audios,
  recordingService,
  onFinish,
}: UseGameLoopProps) {
  const [gameState, setGameState] = useState<GameState>('preparacao');
  const [countdownNumber, setCountdownNumber] = useState<number>(3);
  const [activeCommand, setActiveCommand] = useState<ActiveCommandState | null>(null);
  const [activeEntertainment, setActiveEntertainment] = useState<ActiveEntertainmentState | null>(null);
  const [activePreCommand, setActivePreCommand] = useState<ActivePreCommandState | null>(null);
  const [isAudioActuallyPlaying, setIsAudioActuallyPlaying] = useState<boolean>(false);
  const [progressPercent, setProgressPercent] = useState<number>(0);
  const [remainingTimeSeconds, setRemainingTimeSeconds] = useState<number>(
    settings.durationMinutes * 60
  );
  const [totalCommandsCount, setTotalCommandsCount] = useState<number>(0);
  const [lastPlayedCommandAudioId, setLastPlayedCommandAudioId] = useState<string | undefined>(
    undefined
  );
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [pausedByBackground, setPausedByBackground] = useState<boolean>(false);
  const [recordingResult, setRecordingResult] = useState<RecordingResult | null>(null);

  // Agendador de falas pré-comando (1 frase por min, 2 para 2 min, etc.)
  const preCommandSchedulerRef = useRef<PreCommandSpeechScheduler>(
    new PreCommandSpeechScheduler(audios, settings.durationMinutes)
  );

  // Agendamento da troca de mão (0 ou 1 vez durante o jogo)
  const handSwapScheduleRef = useRef<{ willSwap: boolean; triggerAtCommandIndex: number; hasSwapped: boolean }>({
    willSwap: false,
    triggerAtCommandIndex: -1,
    hasSwapped: false,
  });

  useEffect(() => {
    preCommandSchedulerRef.current.updateAudios(audios);
  }, [audios]);

  const isGameActiveRef = useRef<boolean>(false);
  const countdownIntervalRef = useRef<number | null>(null);

  const stateRef = useRef<GameState>(gameState);
  stateRef.current = gameState;

  const remainingSecondsRef = useRef<number>(remainingTimeSeconds);
  remainingSecondsRef.current = remainingTimeSeconds;

  const waitTimerRef = useRef<number | null>(null);
  const waitStartTimeRef = useRef<number>(0);
  const waitDurationMsRef = useRef<number>(0);
  const waitElapsedBeforePauseRef = useRef<number>(0);
  const animationFrameRef = useRef<number | null>(null);
  const matchClockIntervalRef = useRef<number | null>(null);
  const previousStateBeforePauseRef = useRef<GameState>('espera');

  // Refs para chamadas circulares seguras entre comandos e períodos de espera
  const playCommandRef = useRef<
    ((actionOverride?: CommandAction, retryCount?: number, excludedAudioIds?: string[]) => void) | null
  >(null);
  const startWaitingPeriodRef = useRef<((resumeWithRemainingMs?: number) => void) | null>(null);

  const clearAllTimers = useCallback(() => {
    if (waitTimerRef.current !== null) {
      window.clearTimeout(waitTimerRef.current);
      waitTimerRef.current = null;
    }
    if (countdownIntervalRef.current !== null) {
      window.clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    if (animationFrameRef.current !== null) {
      window.cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (matchClockIntervalRef.current !== null) {
      window.clearInterval(matchClockIntervalRef.current);
      matchClockIntervalRef.current = null;
    }
  }, []);

  const finishGame = useCallback(async () => {
    isGameActiveRef.current = false;
    clearAllTimers();
    globalAudioService.stop();
    await wakeLockManager.release();
    setGameState('finalizacao');
    setRemainingTimeSeconds(0);
    remainingSecondsRef.current = 0;
    setActiveCommand(null);
    setActiveEntertainment(null);
    setActivePreCommand(null);
    setIsAudioActuallyPlaying(false);

    let result: RecordingResult | null = null;
    if (settings.recordGame) {
      result = await recordingService.stopRecording();
    }
    // Desligamento defensivo absoluto: garante que NENHUMA trilha de câmera/mic permaneça ligada no aparelho
    recordingService.cleanupStream();

    setRecordingResult(result);
    setGameState('resultado');
    onFinish?.(result);
  }, [clearAllTimers, onFinish, recordingService, settings.recordGame]);

  useEffect(() => {
    if (
      gameState === 'fala_inicial' ||
      gameState === 'espera' ||
      gameState === 'pre_comando' ||
      gameState === 'comando' ||
      gameState === 'troca_mao' ||
      gameState === 'entretenimento'
    ) {
      if (!matchClockIntervalRef.current) {
        matchClockIntervalRef.current = window.setInterval(() => {
          if (!isGameActiveRef.current) {
            if (matchClockIntervalRef.current !== null) {
              window.clearInterval(matchClockIntervalRef.current);
              matchClockIntervalRef.current = null;
            }
            return;
          }
          setRemainingTimeSeconds((prev) => {
            const next = prev - 1;
            if (next <= 0) {
              if (matchClockIntervalRef.current !== null) {
                window.clearInterval(matchClockIntervalRef.current);
                matchClockIntervalRef.current = null;
              }
              finishGame();
              return 0;
            }
            return next;
          });
        }, 1000);
      }
    } else {
      if (matchClockIntervalRef.current) {
        window.clearInterval(matchClockIntervalRef.current);
        matchClockIntervalRef.current = null;
      }
    }

    return () => {
      if (matchClockIntervalRef.current) {
        window.clearInterval(matchClockIntervalRef.current);
        matchClockIntervalRef.current = null;
      }
    };
  }, [finishGame, gameState]);

  const playHandSwap = useCallback(() => {
    if (!isGameActiveRef.current || remainingSecondsRef.current <= 0) {
      finishGame();
      return;
    }
    if (stateRef.current === 'resultado' || stateRef.current === 'finalizacao') {
      return;
    }

    const swapAudio = pickAudioForCategory('troca_mao', audios);
    if (!swapAudio) {
      playCommandRef.current?.();
      return;
    }

    handSwapScheduleRef.current.hasSwapped = true;
    setActiveCommand(null);
    setActiveEntertainment(null);
    setActivePreCommand(null);
    setIsAudioActuallyPlaying(false);
    setGameState('troca_mao');

    globalAudioService.play({
      src: swapAudio.caminho,
      onStart: () => {
        if (!isGameActiveRef.current) return;
        setIsAudioActuallyPlaying(true);
      },
      onEnded: () => {
        if (!isGameActiveRef.current) return;
        setIsAudioActuallyPlaying(false);
        if (remainingSecondsRef.current <= 0) {
          finishGame();
        } else {
          startWaitingPeriodRef.current?.(500);
        }
      },
      onError: (err) => {
        if (!isGameActiveRef.current) return;
        console.warn('Erro ao reproduzir troca de mão:', err);
        setIsAudioActuallyPlaying(false);
        playCommandRef.current?.();
      },
    });
  }, [audios, finishGame]);

  const playCommand = useCallback(
    (actionOverride?: CommandAction, retryCount: number = 0, excludedAudioIds: string[] = []) => {
      if (!isGameActiveRef.current || remainingSecondsRef.current <= 0) {
        finishGame();
        return;
      }
      if (stateRef.current === 'resultado' || stateRef.current === 'finalizacao') {
        return;
      }

      const action = actionOverride || pickCommandAction();
      const availableAudios =
        excludedAudioIds.length > 0
          ? audios.filter((a) => !excludedAudioIds.includes(a.id))
          : audios;

      let audio = pickCommandAudio(
        action,
        availableAudios,
        lastPlayedCommandAudioId
      );

      // Se não encontrou áudio da ação primária, tenta a ação contrária
      if (!audio) {
        audio = pickCommandAudio(
          action === 'lamber' ? 'cheirar' : 'lamber',
          availableAudios,
          lastPlayedCommandAudioId
        );
      }

      // Se ainda não encontrou mas existem áudios disponíveis
      if (!audio && availableAudios.length > 0) {
        audio = availableAudios[0];
      }

      // Se não há nenhum áudio no manifesto
      if (!audio) {
        if (audios.length === 0) {
          setGameState('pausa');
          setRuntimeError('Nenhum áudio de comando encontrado no manifesto.');
          return;
        }
        // Se todos foram excluídos por erro recente, avança o fluxo sem pausar o jogo
        console.warn('Áudios temporariamente inacessíveis; avançando rodada com segurança.');
        setIsAudioActuallyPlaying(false);
        setTotalCommandsCount((c) => c + 1);
        if (remainingSecondsRef.current <= 0) {
          finishGame();
        } else {
          startWaitingPeriodRef.current?.();
        }
        return;
      }

      setActiveEntertainment(null);
      setActivePreCommand(null);
      setActiveCommand({
        action,
        audioItem: audio,
        playedAt: Date.now(),
      });
      setIsAudioActuallyPlaying(false);
      setGameState('comando');

      globalAudioService.play({
        src: audio.caminho,
        onStart: () => {
          if (!isGameActiveRef.current) return;
          setIsAudioActuallyPlaying(true);
        },
        onEnded: () => {
          if (!isGameActiveRef.current) return;
          setIsAudioActuallyPlaying(false);
          setLastPlayedCommandAudioId(audio.id);
          setTotalCommandsCount((c) => c + 1);

          if (remainingSecondsRef.current <= 0) {
            finishGame();
          } else {
            startWaitingPeriodRef.current?.();
          }
        },
        onError: (err) => {
          if (!isGameActiveRef.current) return;
          console.warn(`Erro no áudio de comando (${audio.caminho}):`, err);

          if (retryCount < 1) {
            window.setTimeout(() => {
              if (!isGameActiveRef.current) return;
              playCommandRef.current?.(action, retryCount + 1, [...excludedAudioIds, audio.id]);
            }, 300);
          } else {
            // NUNCA trava ou pausa o jogo no meio da diversão dos jogadores.
            // Recupera graciosamente avançando a rodada sem interrupções indesejadas.
            console.warn(`Recuperação automática do jogo após erro de áudio.`);
            setIsAudioActuallyPlaying(false);
            setTotalCommandsCount((c) => c + 1);
            if (remainingSecondsRef.current <= 0) {
              finishGame();
            } else {
              startWaitingPeriodRef.current?.();
            }
          }
        },
      });
    },
    [audios, finishGame, lastPlayedCommandAudioId]
  );

  const playPreCommand = useCallback(
    (preSpeech: { category: 'frases' | 'intervalos'; item: AudioItem }, targetAction: CommandAction) => {
      if (!isGameActiveRef.current || remainingSecondsRef.current <= 0) {
        finishGame();
        return;
      }
      if (stateRef.current === 'resultado' || stateRef.current === 'finalizacao') {
        return;
      }

      setActiveCommand(null);
      setActiveEntertainment(null);
      setActivePreCommand({
        category: preSpeech.category,
        audioItem: preSpeech.item,
        targetAction,
        playedAt: Date.now(),
      });
      setIsAudioActuallyPlaying(false);
      setGameState('pre_comando');

      globalAudioService.play({
        src: preSpeech.item.caminho,
        onStart: () => {
          if (!isGameActiveRef.current) return;
          setIsAudioActuallyPlaying(true);
        },
        onEnded: () => {
          if (!isGameActiveRef.current) return;
          setIsAudioActuallyPlaying(false);
          playCommandRef.current?.(targetAction);
        },
        onError: (err) => {
          if (!isGameActiveRef.current) return;
          console.warn(`Erro na fala pré-comando (${preSpeech.item.caminho}):`, err);
          setIsAudioActuallyPlaying(false);
          playCommandRef.current?.(targetAction);
        },
      });
    },
    [finishGame]
  );

  const triggerNextStep = useCallback(() => {
    if (!isGameActiveRef.current || remainingSecondsRef.current <= 0) {
      finishGame();
      return;
    }
    if (stateRef.current === 'resultado' || stateRef.current === 'finalizacao') {
      return;
    }

    // 1. Checar se é momento da Troca de Mão (0 ou 1 vez no jogo)
    const hs = handSwapScheduleRef.current;
    if (hs.willSwap && !hs.hasSwapped && totalCommandsCount >= hs.triggerAtCommandIndex) {
      playHandSwap();
      return;
    }

    // 2. Sorteio do comando ("lamber" ou "cheirar")
    const targetAction = pickCommandAction();

    // 3. Checa fala pré-comando (2 intervalos para 1 frase)
    const shouldPreSpeech = preCommandSchedulerRef.current.shouldPlayPreSpeech(totalCommandsCount);
    if (shouldPreSpeech) {
      const preSpeech = preCommandSchedulerRef.current.getNextPreCommandSpeech();
      if (preSpeech) {
        playPreCommand(preSpeech, targetAction);
        return;
      }
    }

    // 4. Comando direto
    playCommandRef.current?.(targetAction);
  }, [
    finishGame,
    playHandSwap,
    playPreCommand,
    totalCommandsCount,
  ]);

  const startWaitingPeriod = useCallback(
    (resumeWithRemainingMs?: number) => {
      if (!isGameActiveRef.current || remainingSecondsRef.current <= 0) {
        finishGame();
        return;
      }
      if (stateRef.current === 'resultado' || stateRef.current === 'finalizacao') {
        return;
      }

      clearAllTimers();
      setGameState('espera');
      setActiveCommand(null);
      setActiveEntertainment(null);
      setActivePreCommand(null);
      setIsAudioActuallyPlaying(false);

      const totalDuration = resumeWithRemainingMs ?? calculateWaitTimeMs(settings.speed);
      waitDurationMsRef.current = totalDuration;
      waitStartTimeRef.current = performance.now();
      waitElapsedBeforePauseRef.current = 0;

      const updateProgress = () => {
        if (!isGameActiveRef.current) return;
        const now = performance.now();
        const elapsed = now - waitStartTimeRef.current + waitElapsedBeforePauseRef.current;
        const pct = Math.min(100, (elapsed / waitDurationMsRef.current) * 100);
        setProgressPercent(pct);

        if (pct < 100) {
          animationFrameRef.current = window.requestAnimationFrame(updateProgress);
        }
      };

      animationFrameRef.current = window.requestAnimationFrame(updateProgress);

      waitTimerRef.current = window.setTimeout(() => {
        if (!isGameActiveRef.current) return;
        setProgressPercent(100);
        triggerNextStep();
      }, totalDuration);
    },
    [clearAllTimers, finishGame, settings.speed, triggerNextStep]
  );

  // Manter refs sempre sincronizadas com a versão mais recente
  playCommandRef.current = playCommand;
  startWaitingPeriodRef.current = startWaitingPeriod;

  const startInitialSpeech = useCallback(() => {
    if (!isGameActiveRef.current) return;
    if (stateRef.current === 'resultado' || stateRef.current === 'finalizacao') return;

    const initialAudios = audios.filter((a) => a.categoria === 'inicio');
    if (initialAudios.length === 0) {
      startWaitingPeriodRef.current?.();
      return;
    }

    // Usar o áudio de voz de explicação
    const explanationAudio =
      initialAudios.find((a) => a.nomeArquivo.includes('abertura') || a.nomeArquivo.includes('explicar')) ||
      initialAudios[0];

    setGameState('fala_inicial');
    setIsAudioActuallyPlaying(false);

    globalAudioService.play({
      src: explanationAudio.caminho,
      onStart: () => {
        if (!isGameActiveRef.current) return;
        setIsAudioActuallyPlaying(true);
      },
      onEnded: () => {
        if (!isGameActiveRef.current) return;
        setIsAudioActuallyPlaying(false);
        startWaitingPeriodRef.current?.(300);
      },
      onError: (err) => {
        if (!isGameActiveRef.current) return;
        console.warn('Erro ao reproduzir fala inicial:', err);
        setIsAudioActuallyPlaying(false);
        startWaitingPeriodRef.current?.(300);
      },
    });
  }, [audios]);

  const startGame = useCallback(async () => {
    clearAllTimers();
    globalAudioService.stop();
    await globalAudioService.unlock();

    if (audios.length > 0) {
      globalAudioService.preload(audios.map((a) => a.caminho));
    }

    isGameActiveRef.current = true;
    setGameState('contagem_regressiva');
    setCountdownNumber(3);
    setRemainingTimeSeconds(settings.durationMinutes * 60);
    remainingSecondsRef.current = settings.durationMinutes * 60;
    setTotalCommandsCount(0);
    setRuntimeError(null);
    setPausedByBackground(false);

    const swapPlan = decideHandSwapSchedule(settings.durationMinutes);
    handSwapScheduleRef.current = {
      willSwap: swapPlan.willSwap,
      triggerAtCommandIndex: swapPlan.triggerAtCommandIndex,
      hasSwapped: false,
    };

    preCommandSchedulerRef.current.reset(settings.durationMinutes);

    await wakeLockManager.acquire();

    if (settings.recordGame) {
      recordingService.startRecording();
    }

    let currentCount = 3;
    countdownIntervalRef.current = window.setInterval(() => {
      if (!isGameActiveRef.current) {
        if (countdownIntervalRef.current !== null) {
          window.clearInterval(countdownIntervalRef.current);
          countdownIntervalRef.current = null;
        }
        return;
      }
      currentCount -= 1;
      if (currentCount > 0) {
        setCountdownNumber(currentCount);
      } else {
        if (countdownIntervalRef.current !== null) {
          window.clearInterval(countdownIntervalRef.current);
          countdownIntervalRef.current = null;
        }
        startInitialSpeech();
      }
    }, 700);
  }, [clearAllTimers, recordingService, settings.durationMinutes, settings.recordGame, startInitialSpeech]);

  const pauseGame = useCallback(
    (fromBackground = false) => {
      if (!isGameActiveRef.current || stateRef.current === 'pausa' || stateRef.current === 'resultado' || stateRef.current === 'finalizacao') {
        return;
      }

      previousStateBeforePauseRef.current = stateRef.current;
      setGameState('pausa');
      setPausedByBackground(fromBackground);

      if (previousStateBeforePauseRef.current === 'espera') {
        const now = performance.now();
        const elapsed = now - waitStartTimeRef.current + waitElapsedBeforePauseRef.current;
        waitElapsedBeforePauseRef.current = elapsed;
      }

      clearAllTimers();
      globalAudioService.pause();

      if (settings.recordGame) {
        recordingService.pauseRecording();
      }
    },
    [clearAllTimers, recordingService, settings.recordGame]
  );

  const resumeGame = useCallback(async () => {
    if (stateRef.current !== 'pausa') return;

    setPausedByBackground(false);
    setRuntimeError(null);
    await wakeLockManager.acquire();

    if (settings.recordGame) {
      recordingService.resumeRecording();
    }

    const prevState = previousStateBeforePauseRef.current;

    if (prevState === 'espera') {
      const remainingMs = Math.max(
        150,
        waitDurationMsRef.current - waitElapsedBeforePauseRef.current
      );
      startWaitingPeriod(remainingMs);
    } else if (
      prevState === 'comando' ||
      prevState === 'pre_comando' ||
      prevState === 'troca_mao' ||
      prevState === 'entretenimento' ||
      prevState === 'fala_inicial'
    ) {
      setGameState(prevState);
      globalAudioService.resume();
    } else {
      startWaitingPeriod();
    }
  }, [recordingService, settings.recordGame, startWaitingPeriod]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (
          stateRef.current === 'contagem_regressiva' ||
          stateRef.current === 'fala_inicial' ||
          stateRef.current === 'espera' ||
          stateRef.current === 'pre_comando' ||
          stateRef.current === 'comando' ||
          stateRef.current === 'troca_mao' ||
          stateRef.current === 'entretenimento'
        ) {
          pauseGame(true);
        }
      } else {
        wakeLockManager.reacquireIfNeeded();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [pauseGame]);

  useEffect(() => {
    return () => {
      isGameActiveRef.current = false;
      clearAllTimers();
      globalAudioService.stop();
      wakeLockManager.release();
      recordingService.cleanupStream();
    };
  }, [clearAllTimers, recordingService]);

  return {
    gameState,
    countdownNumber,
    activeCommand,
    activeEntertainment,
    activePreCommand,
    isAudioActuallyPlaying,
    progressPercent,
    remainingTimeSeconds,
    totalCommandsCount,
    runtimeError,
    pausedByBackground,
    recordingResult,
    startGame,
    pauseGame,
    resumeGame,
    finishGame,
  };
}

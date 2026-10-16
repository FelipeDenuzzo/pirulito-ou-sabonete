import React, { useState, useEffect, useRef, useCallback } from 'react';
import { SettingsIcon, ChevronLeftIcon, ChevronRightIcon, PlayIcon, VideoCameraIcon } from './icons/Icons';

interface HomeScreenProps {
  onStartGame: () => void;
  onOpenSettings: () => void;
  hasMandatoryAudios: boolean;
  recordGame: boolean;
  onToggleRecord: () => void;
}

interface SlideData {
  id: number;
  imageSrc: string;
  altText: string;
  stepLabel: string;
  shortInstruction: string;
}

const SLIDES: SlideData[] = [
  {
    id: 0,
    imageSrc: '/images/intro_1_capa.png',
    altText: 'Cheira o Pirulito, Lambe o Sabonete - Apresentação do jogo',
    stepLabel: 'Início',
    shortInstruction: 'A brincadeira de reflexos e muita diversão!',
  },
  {
    id: 1,
    imageSrc: '/images/intro_2_passo1.png',
    altText: 'Passo 1: Cada jogador segura um pirulito em uma mão e um sabonete na outra',
    stepLabel: 'Passo 1 de 3',
    shortInstruction: 'Pirulito em uma mão, sabonete na outra.',
  },
  {
    id: 2,
    imageSrc: '/images/intro_3_passo2.png',
    altText: 'Passo 2: Apoiem o celular onde todos possam ouvir a voz com clareza',
    stepLabel: 'Passo 2 de 3',
    shortInstruction: 'Apoiem o celular onde todos possam ouvir.',
  },
  {
    id: 3,
    imageSrc: '/images/intro_4_passo3.png',
    altText: 'Passo 3: Obedeçam à voz imediatamente: lambam o pirulito ou cheirem o sabonete',
    stepLabel: 'Passo 3 de 3',
    shortInstruction: 'Obedeçam à voz imediatamente!',
  },
  {
    id: 4,
    imageSrc: '/images/intro_5_comecar.png',
    altText: 'Cheira o Pirulito, Lambe o Sabonete - Começar jogo',
    stepLabel: 'Pronto!',
    shortInstruction: 'Todos a postos? Toquem em Começar!',
  },
];

export const HomeScreen: React.FC<HomeScreenProps> = ({
  onStartGame,
  onOpenSettings,
  hasMandatoryAudios,
  recordGame,
  onToggleRecord,
}) => {
  const [currentSlideIndex, setCurrentSlideIndex] = useState<number>(0);
  const touchStartXRef = useRef<number | null>(null);
  const touchEndXRef = useRef<number | null>(null);

  // Pré-carregamento imediato de todas as 5 imagens para transição instantânea
  useEffect(() => {
    SLIDES.forEach((slide) => {
      const img = new Image();
      img.src = slide.imageSrc;
    });
  }, []);

  const totalSlides = SLIDES.length;
  const isFirstSlide = currentSlideIndex === 0;
  const isLastSlide = currentSlideIndex === totalSlides - 1;
  const currentSlide = SLIDES[currentSlideIndex];

  const handleNext = useCallback(() => {
    if (currentSlideIndex < totalSlides - 1) {
      setCurrentSlideIndex((prev) => prev + 1);
    }
  }, [currentSlideIndex, totalSlides]);

  const handlePrev = useCallback(() => {
    if (currentSlideIndex > 0) {
      setCurrentSlideIndex((prev) => prev - 1);
    }
  }, [currentSlideIndex]);

  const handleGoToSlide = (index: number) => {
    if (index >= 0 && index < totalSlides) {
      setCurrentSlideIndex(index);
    }
  };

  // Suporte a swipe no celular
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0].clientX;
    touchEndXRef.current = null;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndXRef.current = e.touches[0].clientX;
  };

  const handleTouchEnd = () => {
    if (touchStartXRef.current === null || touchEndXRef.current === null) return;
    const diff = touchStartXRef.current - touchEndXRef.current;
    const minSwipeDistance = 45;

    if (diff > minSwipeDistance) {
      if (!isLastSlide) {
        handleNext();
      }
    } else if (diff < -minSwipeDistance) {
      if (!isFirstSlide) {
        handlePrev();
      }
    }
    touchStartXRef.current = null;
    touchEndXRef.current = null;
  };

  // Navegação por teclado
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ') {
        if (!isLastSlide) {
          handleNext();
        } else if (hasMandatoryAudios) {
          onStartGame();
        }
      } else if (e.key === 'ArrowLeft') {
        handlePrev();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleNext, handlePrev, isLastSlide, hasMandatoryAudios, onStartGame]);

  return (
    <div className="screen-container home-screen-story">
      {/* Barra Superior com Configurações em Evidência e Atalho de Início */}
      <header className="story-top-bar">
        <div className="story-badge-pill" aria-label={`Slide ${currentSlideIndex + 1} de ${totalSlides}`}>
          <span className="story-step-dot active" />
          <span>{currentSlide.stepLabel}</span>
        </div>

        <div className="top-bar-actions">
          {!isLastSlide && (
            <button
              type="button"
              className="btn-quick-play"
              onClick={onStartGame}
              disabled={!hasMandatoryAudios}
              title="Pular introdução e começar imediatamente"
            >
              <PlayIcon size={15} />
              <span>Jogar Direto</span>
            </button>
          )}

          {/* Botão de Configurações Muito Mais Evidente */}
          <button
            type="button"
            className="btn-settings-header btn-settings-evident"
            onClick={onOpenSettings}
            title="Abrir configurações de tempo, ritmo e som"
            aria-label="Abrir configurações do jogo"
          >
            <SettingsIcon size={20} className="settings-gear-animated" />
            <span className="settings-btn-text">Configurações</span>
          </button>
        </div>
      </header>

      {/* Container Central da Imagem / Slide Ilustrado */}
      <main
        className="story-stage-wrapper"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        role="region"
        aria-label="Apresentação do jogo Pirulito ou Sabonete"
      >
        <div className="story-card-viewport">
          <img
            key={currentSlide.imageSrc}
            src={currentSlide.imageSrc}
            alt={currentSlide.altText}
            className="story-comic-image"
            draggable={false}
          />

          {/* Hotzone interativa no último slide sobre a palavra COMEÇAR */}
          {isLastSlide && (
            <button
              type="button"
              className="hotzone-start-btn"
              onClick={onStartGame}
              disabled={!hasMandatoryAudios}
              aria-label="Começar jogo agora"
              title="Clique para Começar o Jogo"
            >
              <span className="hotzone-pulse-circle" />
            </button>
          )}

          {/* Setas de navegação direta sobre a imagem (laterais) */}
          {!isFirstSlide && (
            <button
              type="button"
              className="side-nav-arrow arrow-left"
              onClick={handlePrev}
              aria-label="Slide anterior"
            >
              <ChevronLeftIcon size={26} />
            </button>
          )}

          {!isLastSlide && (
            <button
              type="button"
              className="side-nav-arrow arrow-right"
              onClick={handleNext}
              aria-label="Próximo slide"
            >
              <ChevronRightIcon size={26} />
            </button>
          )}
        </div>
      </main>

      {/* Barra Inferior com Indicadores, Toggle de Câmera e Botões de Ação */}
      <footer className="story-bottom-controls">
        {/* Indicadores de bolinha (Pills de paginação) */}
        <div className="story-dots-row" role="tablist" aria-label="Navegação dos slides">
          {SLIDES.map((slide, idx) => (
            <button
              key={slide.id}
              type="button"
              role="tab"
              aria-selected={idx === currentSlideIndex}
              aria-label={`Ir para ${slide.stepLabel}`}
              className={`story-dot ${idx === currentSlideIndex ? 'active' : ''}`}
              onClick={() => handleGoToSlide(idx)}
            />
          ))}
        </div>

        {/* Opção Rápida de Gravar a Câmera da Tela / Partida */}
        <div className="home-camera-toggle-card">
          <button
            type="button"
            className={`camera-toggle-btn ${recordGame ? 'active' : ''}`}
            onClick={onToggleRecord}
            aria-pressed={recordGame}
            title={recordGame ? 'Gravação pela câmera ATIVADA (clique para desativar)' : 'Gravação pela câmera DESATIVADA (clique para ativar)'}
          >
            <div className="camera-toggle-info">
              <div className={`camera-icon-wrapper ${recordGame ? 'icon-on' : 'icon-off'}`}>
                <VideoCameraIcon size={20} />
                {recordGame && <span className="camera-rec-dot" />}
              </div>
              <div className="camera-text-col">
                <span className="camera-toggle-title">Gravar Reações com a Câmera</span>
                <span className="camera-toggle-desc">
                  {recordGame
                    ? '📹 Câmera ativada: salvará o vídeo da partida'
                    : 'Toque para filmar e registrar as reações'}
                </span>
              </div>
            </div>
            <div className={`camera-toggle-switch ${recordGame ? 'switch-on' : 'switch-off'}`}>
              <span className="switch-slider" />
              <span className="switch-text-status">{recordGame ? 'LIGADA' : 'DESLIGADA'}</span>
            </div>
          </button>
        </div>

        {/* Linha de Botões de Ação */}
        <div className="story-action-row">
          {!isFirstSlide && (
            <button
              type="button"
              className="btn btn-secondary story-nav-btn"
              onClick={handlePrev}
              aria-label="Voltar para slide anterior"
            >
              <ChevronLeftIcon size={18} />
              <span>Anterior</span>
            </button>
          )}

          {isLastSlide ? (
            <button
              type="button"
              className={`btn btn-primary btn-giant start-game-btn ${recordGame ? 'start-with-camera' : ''}`}
              onClick={onStartGame}
              disabled={!hasMandatoryAudios}
              aria-label="Começar o jogo agora"
            >
              <PlayIcon size={24} />
              <span>{recordGame ? 'COMEÇAR (COM GRAVAÇÃO)' : 'COMEÇAR JOGO'}</span>
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary story-nav-btn next-primary-btn"
              onClick={handleNext}
              aria-label="Avançar para o próximo passo"
            >
              <span>Próximo</span>
              <ChevronRightIcon size={18} />
            </button>
          )}
        </div>

        {/* Alerta se faltar áudios obrigatórios */}
        {!hasMandatoryAudios && (
          <div className="mandatory-missing-alert" role="alert" style={{ marginTop: '12px' }}>
            ⚠️ Áudios de lamber e cheirar não encontrados em <code>public/audio/</code>.
          </div>
        )}
      </footer>
    </div>
  );
};

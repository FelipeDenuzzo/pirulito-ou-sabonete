import { useState, useEffect, useCallback } from 'react';
import type { AudioCategory, AudioCategoryStatus, AudioItem, AudioManifest } from '../types/audio';

export interface UseAudioManifestResult {
  manifest: AudioManifest | null;
  isLoading: boolean;
  error: string | null;
  items: AudioItem[];
  categoryStatuses: AudioCategoryStatus[];
  hasMandatoryAudios: boolean;
  missingMandatoryCategories: AudioCategory[];
  reload: () => Promise<void>;
}

export function useAudioManifest(): UseAudioManifestResult {
  const [manifest, setManifest] = useState<AudioManifest | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchManifest = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`/audio-manifest.json?t=${Date.now()}`);
      if (!res.ok) {
        throw new Error(`Não foi possível carregar o manifesto (HTTP ${res.status}). Verifique se public/audio-manifest.json existe.`);
      }
      const data: AudioManifest = await res.json();
      setManifest(data);
    } catch (err: unknown) {
      console.warn('Erro ao carregar manifesto de áudio:', err);
      setError(err instanceof Error ? err.message : 'Falha desconhecida ao ler áudios.');
      setManifest(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchManifest();
  }, [fetchManifest]);

  const items = manifest?.itens || [];

  const lamberItems = items.filter((i) => i.categoria === 'lamber');
  const lamberRapidoItems = items.filter((i) => i.categoria === 'lamber_rapido');
  const cheirarItems = items.filter((i) => i.categoria === 'cheirar');
  const cheirarRapidoItems = items.filter((i) => i.categoria === 'cheirar_rapido');
  const frasesItems = items.filter((i) => i.categoria === 'frases');
  const intervalosItems = items.filter((i) => i.categoria === 'intervalos');
  const trocaMaoItems = items.filter((i) => i.categoria === 'troca_mao');
  const inicioItems = items.filter((i) => i.categoria === 'inicio');

  const totalLamber = lamberItems.length + lamberRapidoItems.length;
  const totalCheirar = cheirarItems.length + cheirarRapidoItems.length;

  const categoryStatuses: AudioCategoryStatus[] = [
    {
      key: 'lamber_rapido',
      label: 'Comando: Lamber Rápido',
      isMandatory: false,
      count: lamberRapidoItems.length,
      items: lamberRapidoItems,
    },
    {
      key: 'cheirar_rapido',
      label: 'Comando: Cheirar Rápido',
      isMandatory: false,
      count: cheirarRapidoItems.length,
      items: cheirarRapidoItems,
    },
    {
      key: 'lamber',
      label: 'Comando: Lamber o Pirulito',
      isMandatory: totalLamber === 0,
      count: lamberItems.length,
      items: lamberItems,
    },
    {
      key: 'cheirar',
      label: 'Comando: Cheirar o Sabonete',
      isMandatory: totalCheirar === 0,
      count: cheirarItems.length,
      items: cheirarItems,
    },
    {
      key: 'frases',
      label: 'Frases de Distração',
      isMandatory: false,
      count: frasesItems.length,
      items: frasesItems,
    },
    {
      key: 'intervalos',
      label: 'Intervalos / Intercalações',
      isMandatory: false,
      count: intervalosItems.length,
      items: intervalosItems,
    },
    {
      key: 'troca_mao',
      label: 'Troca de Mão',
      isMandatory: false,
      count: trocaMaoItems.length,
      items: trocaMaoItems,
    },
    {
      key: 'inicio',
      label: 'Fala Inicial de Abertura',
      isMandatory: false,
      count: inicioItems.length,
      items: inicioItems,
    },
  ];

  const missingMandatoryCategories: AudioCategory[] = [];
  if (totalLamber === 0) missingMandatoryCategories.push('lamber');
  if (totalCheirar === 0) missingMandatoryCategories.push('cheirar');

  const hasMandatoryAudios = missingMandatoryCategories.length === 0;

  return {
    manifest,
    isLoading,
    error,
    items,
    categoryStatuses,
    hasMandatoryAudios,
    missingMandatoryCategories,
    reload: fetchManifest,
  };
}

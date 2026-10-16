export type AudioCategory =
  | 'inicio'
  | 'lamber'
  | 'lamber_rapido'
  | 'cheirar'
  | 'cheirar_rapido'
  | 'frases'
  | 'intervalos'
  | 'troca_mao'
  | 'curiosidades'
  | 'piadas';

export interface AudioItem {
  id: string;
  categoria: AudioCategory;
  caminho: string;
  nomeArquivo: string;
  tamanhoBytes?: number;
  transcricao?: string;
}

export interface AudioManifest {
  versao: number;
  geradoEm: string;
  totalItens: number;
  categorias: Record<string, number>;
  itens: AudioItem[];
}

export interface AudioCategoryStatus {
  key: AudioCategory;
  label: string;
  isMandatory: boolean;
  count: number;
  items: AudioItem[];
}

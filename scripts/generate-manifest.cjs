/**
 * Script gerador do manifesto de áudios para "Pirulito ou Sabonete"
 * Varre as pastas de áudio em public/audio e gera public/audio-manifest.json
 */
const fs = require('fs');
const path = require('path');

const PUBLIC_DIR = path.resolve(__dirname, '../public');
const AUDIO_BASE_DIR = path.join(PUBLIC_DIR, 'audio');
const MANIFEST_PATH = path.join(PUBLIC_DIR, 'audio-manifest.json');

const CATEGORIES = [
  { key: 'inicio', folder: path.join(AUDIO_BASE_DIR, 'inicio'), label: 'Abertura / Início' },
  { key: 'lamber', folder: path.join(AUDIO_BASE_DIR, 'comandos/lamber'), label: 'Comando: Lamber' },
  { key: 'lamber_rapido', folder: path.join(AUDIO_BASE_DIR, 'comandos/lamber_rapido'), label: 'Comando: Lamber Rápido' },
  { key: 'cheirar', folder: path.join(AUDIO_BASE_DIR, 'comandos/cheirar'), label: 'Comando: Cheirar' },
  { key: 'cheirar_rapido', folder: path.join(AUDIO_BASE_DIR, 'comandos/cheirar_rapido'), label: 'Comando: Cheirar Rápido' },
  { key: 'frases', folder: path.join(AUDIO_BASE_DIR, 'frases'), label: 'Frases (Distração pré-comando)' },
  { key: 'intervalos', folder: path.join(AUDIO_BASE_DIR, 'intervalos'), label: 'Intervalos (Intercalações)' },
  { key: 'troca_mao', folder: path.join(AUDIO_BASE_DIR, 'troca_mao'), label: 'Troca de Mão (Especial)' },
  { key: 'curiosidades', folder: path.join(AUDIO_BASE_DIR, 'curiosidades'), label: 'Curiosidades (Opcional)' },
  { key: 'piadas', folder: path.join(AUDIO_BASE_DIR, 'piadas'), label: 'Piadas (Opcional)' }
];

const VALID_EXTENSIONS = new Set(['.mp3', '.wav', '.m4a']);

function scanAudios() {
  const items = [];
  const summary = {};

  for (const cat of CATEGORIES) {
    summary[cat.key] = 0;
    if (!fs.existsSync(cat.folder)) {
      fs.mkdirSync(cat.folder, { recursive: true });
    }

    const files = fs.readdirSync(cat.folder);
    for (const file of files) {
      const ext = path.extname(file).toLowerCase();
      if (!VALID_EXTENSIONS.has(ext)) {
        continue;
      }

      const filePath = path.join(cat.folder, file);
      const stat = fs.statSync(filePath);
      if (!stat.isFile()) continue;

      // Caminho relativo normalizado para web (com suporte a espaços e acentos via encodeURI se necessário)
      const relativeSegments = path.relative(PUBLIC_DIR, filePath).split(path.sep);
      const relativeToPublic = '/' + relativeSegments.join('/');
      const baseName = path.basename(file, path.extname(file));

      // Verificar se existe arquivo de transcrição companheiro (.txt)
      const txtPath = path.join(cat.folder, `${baseName}.txt`);
      let transcricao = '';
      if (fs.existsSync(txtPath)) {
        try {
          transcricao = fs.readFileSync(txtPath, 'utf-8').trim();
        } catch {
          transcricao = '';
        }
      }

      const id = `${cat.key}_${baseName}`
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9_-]/g, '_');

      items.push({
        id,
        categoria: cat.key,
        caminho: relativeToPublic,
        nomeArquivo: file,
        tamanhoBytes: stat.size,
        transcricao: transcricao || undefined
      });

      summary[cat.key]++;
    }
  }

  const manifest = {
    versao: 2,
    geradoEm: new Date().toISOString(),
    totalItens: items.length,
    categorias: summary,
    itens: items
  };

  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2), 'utf-8');

  console.log('====================================================');
  console.log('Manifesto de áudios gerado com sucesso!');
  console.log(`Arquivo: ${MANIFEST_PATH}`);
  console.log('----------------------------------------------------');
  for (const cat of CATEGORIES) {
    const count = summary[cat.key];
    const status = count > 0 ? `✅ ${count} arquivo(s)` : '⚪ 0 arquivos';
    console.log(`- ${cat.label.padEnd(36)}: ${status}`);
  }
  console.log('====================================================');
}

scanAudios();

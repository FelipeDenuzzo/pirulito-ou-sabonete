/**
 * Script para limpar áudios das pastas public/audio e restaurar estado vazio
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const AUDIO_DIR = path.resolve(__dirname, '../public/audio');

function cleanDirectory(dir) {
  if (!fs.existsSync(dir)) return;
  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      cleanDirectory(fullPath);
    } else if (entry.name !== '.gitkeep') {
      fs.unlinkSync(fullPath);
      console.log(`Removido: ${path.relative(AUDIO_DIR, fullPath)}`);
    }
  }
}

console.log('Limpando áudios em public/audio...');
cleanDirectory(AUDIO_DIR);

console.log('\nAtualizando manifesto...');
execSync('node scripts/generate-manifest.cjs', { stdio: 'inherit' });

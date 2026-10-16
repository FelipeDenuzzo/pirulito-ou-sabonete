/**
 * Script auxiliar para gerar áudios de teste/demonstração para desenvolvimento.
 * Usa o sintetizador de voz do macOS ('say' com voz pt_BR) ou gera WAV PCM sintético.
 * Também cria arquivos .txt com a transcrição opcional.
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const PUBLIC_DIR = path.resolve(__dirname, '../public');
const AUDIO_DIR = path.join(PUBLIC_DIR, 'audio');

const SAMPLES = [
  {
    folder: 'inicio',
    filename: 'abertura_valendo.wav',
    text: 'Atenção jogadores! Pirulito em uma mão, sabonete na outra! Valendo!',
  },
  {
    folder: 'comandos/lamber',
    filename: 'lamber_1.wav',
    text: 'Lamber o pirulito!',
  },
  {
    folder: 'comandos/lamber',
    filename: 'lamber_2.wav',
    text: 'Lambam o pirulito bem rápido!',
  },
  {
    folder: 'comandos/cheirar',
    filename: 'cheirar_1.wav',
    text: 'Cheirar o sabonete!',
  },
  {
    folder: 'comandos/cheirar',
    filename: 'cheirar_2.wav',
    text: 'Cheirem o sabonete bem fundo!',
  },
  {
    folder: 'curiosidades',
    filename: 'curiosidade_babilonia.wav',
    text: 'Sabiam que a fórmula do primeiro sabonete foi gravada em argila pelos babilônios há 4800 anos?',
  },
  {
    folder: 'piadas',
    filename: 'piada_extrato.wav',
    text: 'O que o sabonete foi fazer no banco? Foi tirar um extrato bem cheiroso!',
  },
];

function generatePureWav(filePath, durationSec = 1.5, freq = 440) {
  const sampleRate = 22050;
  const numSamples = Math.floor(sampleRate * durationSec);
  const dataSize = numSamples * 2;
  const buffer = Buffer.alloc(44 + dataSize);

  // RIFF header
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);

  // fmt subchunk
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // Subchunk1Size (16 for PCM)
  buffer.writeUInt16LE(1, 20);  // AudioFormat (1 for PCM)
  buffer.writeUInt16LE(1, 22);  // NumChannels (1 mono)
  buffer.writeUInt32LE(sampleRate, 24); // SampleRate
  buffer.writeUInt32LE(sampleRate * 2, 28); // ByteRate
  buffer.writeUInt16LE(2, 32);  // BlockAlign
  buffer.writeUInt16LE(16, 34); // BitsPerSample

  // data subchunk
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  // Generate sine tone with smooth envelope
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const env = Math.sin((Math.PI * i) / numSamples); // Hann window
    const sampleVal = Math.sin(2 * Math.PI * freq * t) * env * 30000;
    buffer.writeInt16LE(Math.max(-32768, Math.min(32767, Math.floor(sampleVal))), 44 + i * 2);
  }

  fs.writeFileSync(filePath, buffer);
}

function hasSayCommand() {
  try {
    execSync('which say', { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function generateSamples() {
  console.log('Gerando áudios de amostra para teste local...');
  const canSay = hasSayCommand();

  // Testar se tem voz em português
  let ptVoice = '';
  if (canSay) {
    try {
      const voices = execSync('say -v "?"', { encoding: 'utf-8' });
      if (voices.includes('Luciana')) ptVoice = 'Luciana';
      else if (voices.includes('Fernanda')) ptVoice = 'Fernanda';
      else if (voices.includes('pt_BR')) ptVoice = 'pt_BR';
    } catch {
      ptVoice = '';
    }
  }

  for (const item of SAMPLES) {
    const targetDir = path.join(AUDIO_DIR, item.folder);
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    const targetFile = path.join(targetDir, item.filename);
    const txtFile = path.join(targetDir, item.filename.replace(/\.wav$/, '.txt'));

    // Salvar arquivo de transcrição
    fs.writeFileSync(txtFile, item.text, 'utf-8');

    if (canSay) {
      try {
        const tempAiff = path.join(targetDir, `temp_${Date.now()}_${Math.random().toString(36).substring(7)}.aiff`);
        const voiceArg = ptVoice ? `-v "${ptVoice}"` : '';
        execSync(`say ${voiceArg} "${item.text.replace(/"/g, '\\"')}" -o "${tempAiff}"`);
        execSync(`afconvert -f WAVE -d LEI16 "${tempAiff}" "${targetFile}"`);
        if (fs.existsSync(tempAiff)) fs.unlinkSync(tempAiff);
        console.log(`Gerado com fala: ${item.folder}/${item.filename}`);
        continue;
      } catch (err) {
        console.warn(`Falha no 'say', caindo para tom WAV sintético:`, err.message);
      }
    }

    // Fallback puro WAV
    const freq = item.folder.includes('lamber') ? 660 : item.folder.includes('cheirar') ? 440 : 550;
    generatePureWav(targetFile, 1.8, freq);
    console.log(`Gerado com tom puro WAV: ${item.folder}/${item.filename}`);
  }

  console.log('\nAtualizando o manifesto com os novos arquivos...');
  execSync('node scripts/generate-manifest.cjs', { stdio: 'inherit' });
}

generateSamples();

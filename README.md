# Pirulito ou Sabonete 🍭🧼

Aplicação web **mobile-first** para o jogo presencial em grupo **“Pirulito ou Sabonete”**, inspirada na dinâmica clássica de “vivo ou morto”.

Cada participante segura um pirulito em uma mão e um sabonete na outra. O aplicativo reproduz comandos de voz aleatórios (*“Lamber o pirulito”* e *“Cheirar o sabonete”*) e, em momentos ocasionais, reproduz piadas ou curiosidades para descontrair e testar a concentração dos jogadores.

---

## 🚀 Como Iniciar o Projeto

### Pré-requisitos
- Node.js (versão 18 ou superior).

### Instalação
```bash
# 1. Entre na pasta do projeto
cd pirulito-ou-sabonete

# 2. Instale as dependências
npm install
```

### Executar em Desenvolvimento
```bash
npm run dev
```
O Vite iniciará o servidor local (geralmente em `http://localhost:5173/`).

---

## 🎙️ Como Adicionar e Gerenciar os Áudios

Os áudios são produzidos previamente (por exemplo, no Google AI Studio com vozes realistas) e organizados nas pastas públicas do projeto. O aplicativo não utiliza APIs pagas de síntese de voz em tempo de execução nem faz listagem dinâmica de diretórios pelo navegador.

### 1. Estrutura de Pastas
Coloque seus arquivos de áudio nos formatos **`.mp3`**, **`.wav`** ou **`.m4a`** nas respectivas pastas dentro de `public/audio/`:

```text
public/audio/
├── inicio/                   # Falas de abertura da partida (Opcional)
├── comandos/
│   ├── lamber/               # Áudios com a ordem "Lamber o pirulito" (Obrigatório >= 1)
│   └── cheirar/              # Áudios com a ordem "Cheirar o sabonete" (Obrigatório >= 1)
├── curiosidades/             # Curiosidades rápidas de distração (Opcional)
└── piadas/                   # Piadas curtas de distração (Opcional)
```

*(Opcional: você pode criar um arquivo de texto `.txt` com o mesmo nome do áudio na mesma pasta, como `lamber_1.txt`, para registrar a transcrição).*

### 2. Procedimento Obrigatório
1. **Colocar os arquivos** nas pastas indicadas acima.
2. **Rodar o script** para atualizar o manifesto JSON:
   ```bash
   npm run generate-manifest
   ```
   *(O script varre as pastas e gera o arquivo `public/audio-manifest.json` com os IDs e caminhos).*
3. **Executar ou publicar** a aplicação (`npm run dev` ou `npm run build`).

### Áudios de Amostra para Testes Locais
Se você desejar testar a aplicação imediatamente com áudios reais de teste sem precisar gravá-los manualmente:
```bash
# Gera áudios de teste via sintetizador do sistema ou tom WAV e atualiza o manifesto:
npm run sample-audios

# Quando quiser limpar e voltar ao estado original de pastas vazias:
npm run clean-audios
```

---

## 🔒 Requisitos de Câmera, Microfone e HTTPS

- **Localhost:** Durante o desenvolvimento local em `http://localhost`, os navegadores tratam a conexão como contexto seguro e liberam câmera/microfone normalmente.
- **Produção:** Em produção na internet, a gravação de vídeo (`MediaRecorder` e `getUserMedia`) **EXIGE HTTPS estritamente**. Em conexões HTTP inseguras, o navegador bloqueará o acesso à câmera por política de segurança web.
- **Privacidade Total:** A gravação é processada 100% no navegador do próprio celular. Nenhum vídeo, áudio ou dado dos jogadores é transmitido para servidores ou nuvem.
- **Captura do Alto-Falante:** O microfone do celular grava o som do ambiente ao redor. A fidelidade com que o som do próprio alto-falante é captado de volta pelo microfone varia de aparelho para aparelho (alguns sistemas aplicam cancelamento acústico de eco).

---

## 🎮 Regras e Lógica do Jogo

- **Comandos:** Sorteio independente de *“lamber”* ou *“cheirar”* com probabilidade 50%/50%. Repetições consecutivas são permitidas e esperadas.
- **Anti-Repetição Imediata:** Quando houver mais de um arquivo de áudio disponível para a ação sorteada, o mesmo áudio não é repetido duas vezes consecutivas.
- **Distrações Ocasionais:** Após um bloco aleatório de 4 a 7 comandos, o jogo pode inserir uma única piada ou curiosidade (se habilitadas nas configurações e se houver áudios cadastrados). Usa fila embaralhada que não repete itens até esgotar a categoria.
- **Ritmo e Intervalos:**
  - *Tranquilo:* espera aleatória de 3 a 5 segundos após o término da fala.
  - *Normal:* espera aleatória de 2 a 3,5 segundos.
  - *Rápido:* espera aleatória de 1 a 2 segundos.
- **Término sem cortes:** Se o cronômetro da partida zerar enquanto um comando estiver sendo falado, a fala atual termina por completo antes de a partida ser finalizada.
- **Segundo Plano:** Se o usuário alternar de aplicativo ou a tela apagar, a partida pausa imediatamente. Ao retornar, o jogo exige ação explícita para retomar, evitando acúmulo de comandos.

---

## 🧪 Testes Automatizados

Para rodar a suíte de testes unitários da engine do jogo com Vitest:
```bash
npm run test
```

---

## 📦 Build para Produção

```bash
npm run build
```
Gera a pasta `dist/` otimizada para publicação estática (Netlify, Vercel, Firebase Hosting, Cloudflare Pages, GitHub Pages ou qualquer servidor HTTP/HTTPS).

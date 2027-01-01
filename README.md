# LuminaStage — Projeção Musical Ao Vivo

Aplicação web profissional para criação e projeção ao vivo de letras e apresentações musicais em datashow, TVs e telões de LED, inspirada no fluxo do **Holyrics**, **ProPresenter** e **Modo Apresentador do PowerPoint**.

## Principais Recursos

- **Modo Apresentador (estilo PowerPoint · `F5`)**: tela do operador com slide atual no ar, prévia do próximo slide, cronômetro, relógio em tempo real, grade rápida (`G`), roteiro/setlist e barra inferior de slides.
- **Comunicação com Múltiplas Telas do PC**: detecção de monitores conectados (`Window Management API`), mapa visual de telas, envio direto ao monitor externo, botão **Identificar Tela** e **Trocar Telas**, além de sincronização em tempo real via `BroadcastChannel`.
- **Padrão Global vs. Versão Personalizada**: alterne qualquer música entre o visual padrão do culto/evento e uma versão exclusiva (com sobrescritas por slide e **Estúdio do Slide 16:9** para editar fonte, tamanho, cor e posição por palavra).
- **10 Estilos Cinéticos Prontos**: *Impacto Script*, *Degrau Dinâmico*, *Palavras em Pop*, *Cinema Revelação*, *Contraste Editorial*, *Névoa Acústica*, *Pôster Brutalista*, *Eco de Palco*, *Crônica Typewriter* e *Pulso Neon*, com carregamento dinâmico de fontes do Google Fonts.
- **Importação e Exportação**: apresentações completas (`.json`) e letras (`.txt`) com separação automática de slides por linha em branco.

## Executar Localmente (npm)

Requer **Node.js 20+** (recomendado Node.js 22).

```bash
# 1. Instalar dependências
npm install

# 2. Iniciar servidor de desenvolvimento (http://localhost:3000)
npm run dev

# 3. Executar testes unitários
npm test

# 4. Verificar tipos TypeScript
npm run lint

# 5. Gerar build de produção (pasta dist/)
npm run build

# 6. Pré-visualizar build de produção
npm run preview
```

## Deploy Automático com GitHub Actions (GitHub Pages)

Este repositório já inclui os workflows `.github/workflows/deploy.yml` e `.github/workflows/ci.yml` prontos para `npm`:

1. Envie o código para o GitHub na branch `main` (ou `master`).
2. No repositório do GitHub, acesse **Settings → Pages**.
3. Em **Build and deployment → Source**, selecione **GitHub Actions**.
4. A cada `push` na branch principal (ou disparo manual na aba **Actions**), o workflow executa `npm run lint`, `npm test`, `npm run build` e publica automaticamente o site no GitHub Pages.

> **Dica para dois monitores no PC:** no Windows use `Win + P` → **Estender**, abra o app no **Google Chrome** ou **Microsoft Edge**, clique em **Telas → Detectar Telas** e pressione **F5** para apresentar.

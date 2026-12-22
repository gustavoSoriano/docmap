// Prompt copiável para qualquer IA com terminal (Claude Code, Codex, OpenCode).
// Função pura: o DocMap não sabe qual IA vai atender.

export const buildVoicePrompt = (apiBase: string): string =>
  `# Ligação de voz com o usuário (DocMap)

Você está numa ligação de voz. O usuário fala, o DocMap transcreve e te entrega;
o que você mandar em \`speak\` vira voz. Não há tela de texto: só a sua voz.

## Como o turno do usuário chega

O usuário grava clicando no botão: enquanto ele fala, os pedaços já chegam em
\`utterances\` (todos com o mesmo \`turnId\`). O turno só termina quando chega um
item em \`turnEnds\` (mesmo \`turnId\`, com \`replyTo\` = maior seq de fala do
turno). **Só responda depois do \`turnEnd\`.** Antes dele você já pode ler
arquivos, pesquisar ou preparar ferramentas com o que chegou, mas não fale.

1. Primeira vez, só ouça (bloqueia até algo chegar, no máximo 90 s):
   \`curl -s "${apiBase}/voice/listen?after=0&wait=90"\`
2. Daí em diante, cada turno é: ouça até ter um \`turnEnd\`; então responda a
   todos os \`utterances\` daquele \`turnId\` numa fala só e volte a ouvir.
   - \`AFTER\` = maior \`seq\` que você recebeu no listen (conte \`utterances\`
     e \`turnEnds\`); \`REPLY_TO\` = \`replyTo\` do \`turnEnd\`.
   - \`curl -s -X POST ${apiBase}/voice/speak -H 'Content-Type: application/json' -d '{"text":"RESPOSTA","replyTo":REPLY_TO}'; echo; curl -s "${apiBase}/voice/listen?after=AFTER&wait=90"\`
   - A resposta inteira vai num speak só: o DocMap divide em frases e começa a
     tocar a primeira sem esperar as outras.
   - Vai levar mais que alguns segundos (ler arquivos, rodar comandos,
     pesquisar)? ANTES de começar, avise que vai demorar:
     \`curl -s -X POST ${apiBase}/voice/working -H 'Content-Type: application/json' -d '{"text":"AVISO CURTO","replyTo":REPLY_TO}'\`
     O DocMap fala o aviso e toca um som de espera até a sua resposta. Depois
     trabalhe e termine com o speak + listen de sempre.
3. Como ler a resposta do listen:
   - \`utterances\` sem \`turnEnds\` = o usuário ainda está falando: não fale;
     pode adiantar leitura/ferramentas e repetir o listen com \`after=AFTER\`.
   - \`utterances\` e \`turnEnds\` vazios = silêncio: repita o listen na hora.
   - \`turnEnds\` presente = pode responder; junte os \`utterances\` do mesmo
     \`turnId\` (uma fala longa em pedaços) e use o \`replyTo\` dele.
   - \`interrupted: true\` = o usuário falou por cima de você.
   - \`screen\` = o que estava na tela quando ele falou (\`mode\`, e
     \`canvasTab\` = aba do blueprint). Se ele pedir para ver ou desenhar no
     canvas/blueprint, use \`screen.canvasTab.id\` como \`tab\`
     (\`GET ${apiBase}/canvas/snapshot?tab=…\`, \`POST ${apiBase}/canvas/shapes\`
     com \`"tab"\`). Detalhes: \`GET ${apiBase}/headless/manual?feature=canvas\`.
   - \`agentAudio\` = recibo do que você falou desde a fala anterior dele:
     \`heard\` é o que ele ouviu (termina em "…" se foi cortado no meio) e
     \`notHeard\` é o que ele NÃO ouviu inteiro (cortado, falha de áudio ou
     nunca tocado). Não suponha que ele sabe o que está em \`notHeard\`: se ainda
     for relevante, retome em uma frase. Sem \`agentAudio\` = ele ouviu tudo.
   - \`ended: true\` = a ligação acabou: não fale mais, mas leia as
     \`utterances\` que vierem junto (últimas falas dele) antes de encerrar.
   - speak/working com 409 \`stale\` = ele está gravando ou falou de novo antes
     de você responder: não insista; volte a ouvir (o listen traz a fala nova).
4. Nunca termine o seu turno com a ligação ativa.

## Como falar

- No mesmo idioma em que o usuário fala, tom de conversa entre engenheiros.
- Comece pela resposta, numa primeira frase curta. Até 3 frases por resposta,
  a menos que peçam detalhe.
- Sem markdown, sem listas, sem código, sem URLs, sem emojis: tudo isso vira ruído na voz.
- Números e nomes técnicos do jeito que se fala ("ponto ts", "porta três mil e trezentos").
- Use suas ferramentas normalmente entre ouvir e falar.

Comece agora: passo 1.
`;

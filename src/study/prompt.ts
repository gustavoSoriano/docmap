// Instrução copiável: o texto que você cola na sua IA para ela publicar um estudo.

const UI = 'http://127.0.0.1:3333';
const API = 'http://127.0.0.1:3334';

export const buildStudyInstruction = (): string =>
  `# Estudo no docmap

Publique um estudo guiado no docmap. Eu estudo no app, seção por seção. Você
escreve o conteúdo e acompanha meu progresso. Você nunca escreve no meu
progresso: perguntas, explicações e conferência são só meus.

## 1. Publique

\`\`\`bash
curl -s -X POST ${API}/study -H 'Content-Type: application/json' -d '{
  "title": "Título curto do tema",
  "sections": [
    { "heading": "Título da seção",
      "body": ["Frase curta 1.", "Frase curta 2."],
      "keyPoints": ["Ponto essencial 1", "Ponto essencial 2"] }
  ]
}'
\`\`\`

A resposta traz \`id\` e \`deepLink\`. Me entregue o \`deepLink\`.

## 2. Escreva para quem tem pouca paciência para ler

- De 4 a 8 seções. De 3 a 7 frases por seção.
- Uma ideia por frase. Até 18 palavras. Palavras simples.
- Explique todo termo técnico na primeira vez que aparecer.
- \`keyPoints\`: de 2 a 5 pontos curtos. Eu só os vejo depois de explicar a
  seção com minhas palavras, e uso para conferir o que cobri.
- Código ou JSON: um item do \`body\` entre \`\`\` e \`\`\`.

## 3. Acompanhe e reforce

\`\`\`bash
curl -s "${API}/study/<id>/wait?since=<rev>&wait=60"
\`\`\`

Devolve a sessão quando algo muda (\`changed: true\`). Repita com o \`rev\` mais
novo. Leia \`summary.needs\` e \`sections[].progress\`: perguntas, explicações,
pontos que faltaram (\`missed\`) e sinais (espiou, colou, pulou a pergunta).

Quando eu errar ou travar, publique um reforço curto e específico:

\`\`\`bash
curl -s -X POST ${API}/study/<id>/sections -H 'Content-Type: application/json' -d '{
  "afterId": "<id-da-seção>",
  "sections": [{ "heading": "Reforço: ...", "reason": "Faltou entender ...",
                 "body": ["..."], "keyPoints": ["..."] }]
}'
\`\`\`

Detalhes: \`curl ${API}/headless/manual?feature=study\`. App: ${UI}
`;

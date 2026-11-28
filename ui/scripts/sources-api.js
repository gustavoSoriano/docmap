// ════ Fontes — acesso à API (:3333) ════
// Todo erro vira Error com a mensagem do servidor (inclusive os `problems`
// do 422). Quem chama mostra ao usuário; nada é engolido aqui.

const srcErrorMessage = (res, data, text) => {
  if (data && Array.isArray(data.problems) && data.problems.length) {
    return data.problems.join('; ');
  }
  if (data && (data.detail || data.error)) {
    return [data.error, data.detail].filter(Boolean).join(': ');
  }
  return text || `HTTP ${res.status}`;
};

const srcApi = async (path, opts = {}) => {
  const init = { method: opts.method || 'GET', headers: {} };
  if (opts.body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(opts.body);
  }
  const res = await fetch(path, init);
  const text = await res.text();
  const isJson = (res.headers.get('content-type') || '').includes('json');
  const data = isJson && text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(srcErrorMessage(res, data, text));
  return isJson ? data : text;
};

const srcTopicPath = (id, rest = '') =>
  `/sources/topics/${encodeURIComponent(id)}${rest}`;

// Falha de ação do usuário: registra no console e avisa na tela.
const srcFail = (what, err) => {
  console.error(`Fontes: ${what}`, err);
  toast(`${what}: ${err.message}`);
};

// Banco em memória, só para os testes e a prévia do painel
export function bancoFalso(inicial = {}) {
  const dados = { destinos: [], cotacoes: [], ofertas: [], alertas_radar: [], leads: [], vitrine: [], ...inicial };
  return { dados, from(t) {
    let filtros = [], n = Infinity;
    const q = {
      select: () => q, order: () => q, limit: v => (n = v, q),
      eq: (k, v) => (filtros.push(x => x[k] === v), q),
      gte: (k, v) => (filtros.push(x => x[k] >= v), q),
      insert: x => { dados[t].push({ id: `${t}-${dados[t].length}`, ...x }); return Promise.resolve({ data: null, error: null }); },
      upsert: x => { const i = dados[t].findIndex(y => y.chave === x.chave); if (i < 0) dados[t].push(x); else dados[t][i] = x; return Promise.resolve({ data: null, error: null }); },
      then: (ok, no) => Promise.resolve({ data: dados[t].filter(x => filtros.every(f => f(x))).slice(0, n), error: null }).then(ok, no),
    };
    return q;
  } };
}

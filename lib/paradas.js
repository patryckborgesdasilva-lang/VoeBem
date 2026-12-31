// Dois bilhetes só de ida: origem → parada → destino, com alguns dias na parada.
// Cada trecho é 1 consulta de calendário (com cache de 24h).
import { lerCalendario, periodo } from './calendario.js';

const DIA = 864e5;
const somar = (d, n) => new Date(Date.parse(d) + n * DIA).toISOString().slice(0, 10);

export function melhorCombinacao(primeiro, segundo, min, max) {
  let melhor = null;
  for (const a of primeiro) for (const b of segundo) {
    const dias = Math.round((Date.parse(b.ida) - Date.parse(a.ida)) / DIA);
    if (dias >= min && dias <= max && (!melhor || a.preco + b.preco < melhor.total))
      melhor = { total: a.preco + b.preco, dias, ida1: a.ida, preco1: a.preco, ida2: b.ida, preco2: b.preco };
  }
  return melhor;
}

export async function compararParadas(db, { origem, destino, mes, min, max, paradas }, hoje = new Date()) {
  const datas = periodo(mes, hoje);
  const depois = { inicio: somar(datas.inicio, min), fim: somar(datas.fim, max) };
  const [direto, ...respostas] = await Promise.allSettled([
    lerCalendario(db, { origem, destino, mes, noites: 0 }, hoje),
    ...paradas.map(async p => {
      const [a, b] = await Promise.all([
        lerCalendario(db, { origem: p.de, destino: p.via, mes, noites: 0 }, hoje),
        lerCalendario(db, { origem: p.via, destino: p.para, mes, noites: 0, datas: depois }, hoje),
      ]);
      const c = melhorCombinacao(a.precos, b.precos, min, max);
      return c && { ...p, ...c };
    }),
  ]);
  const opcoes = respostas.filter(r => r.status === 'fulfilled' && r.value).map(r => r.value).sort((a, b) => a.total - b.total);
  const falha = [direto, ...respostas].find(r => r.status === 'rejected');
  if (!opcoes.length && falha) throw falha.reason;
  let semParada = null;
  if (direto.status === 'fulfilled' && direto.value.precos.length) {
    const d = direto.value, menor = d.precos.reduce((a, b) => (b.preco < a.preco ? b : a));
    semParada = { origem: d.origem, destino: d.destino, ...menor };
  }
  return { opcoes, semParada, semPreco: paradas.length - opcoes.length };
}

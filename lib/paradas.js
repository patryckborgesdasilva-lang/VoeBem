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

export async function compararParadas(db, { origem, destino, mes, min = 1, max = 20, paradas = [] }, hoje = new Date()) {
  // Sem mês: os próximos 6 meses, numa consulta só
  const datas = mes ? periodo(mes, hoje) : { inicio: somar(hoje.toISOString().slice(0, 10), 1), fim: somar(hoje.toISOString().slice(0, 10), 180) };
  const depois = { inicio: somar(datas.inicio, min), fim: somar(datas.fim, max) };
  const [direto, ...respostas] = await Promise.allSettled([
    lerCalendario(db, { origem, destino, mes, noites: 0, datas }, hoje),
    ...paradas.map(async p => {
      const [a, b] = await Promise.all([
        lerCalendario(db, { origem: p.de, destino: p.via, mes, noites: 0, datas }, hoje),
        lerCalendario(db, { origem: p.via, destino: p.para, mes, noites: 0, datas: depois }, hoje),
      ]);
      const c = melhorCombinacao(a.precos, b.precos, min, max);
      return c && { ...p, ...c };
    }),
  ]);
  const opcoes = respostas.filter(r => r.status === 'fulfilled' && r.value).map(r => r.value).sort((a, b) => a.total - b.total);
  const falha = [direto, ...respostas].find(r => r.status === 'rejected');
  if (!opcoes.length && falha) throw falha.reason;
  // Os 3 mais baratos, juntando passagem única e caminhos com parada
  const unicas = direto.status === 'fulfilled' ? [...direto.value.precos].sort((a, b) => a.preco - b.preco).slice(0, 3)
    .map(p => ({ total: p.preco, de: direto.value.origem, para: direto.value.destino, ida1: p.ida })) : [];
  return { melhores: [...unicas, ...opcoes].sort((a, b) => a.total - b.total).slice(0, 3), incompleto: Boolean(falha) };
}

// Cidades de parada testadas primeiro: grandes centros de conexão
const CENTROS = ['DOH', 'DXB', 'IST', 'MAD', 'LIS', 'CDG', 'AMS', 'FRA', 'FCO', 'ADD', 'PTY', 'MIA', 'EZE', 'SCL', 'LHR', 'GRU'];
export function escolherParadas(conexoes, quantas = 3) {
  const nota = c => { const i = CENTROS.indexOf(c.via.cod); return i < 0 ? CENTROS.length : i; };
  return [...conexoes].sort((a, b) => nota(a) - nota(b)).slice(0, quantas)
    .map(c => ({ de: c.de, via: c.via.cod, para: c.para.cod, cidade: c.via.cidade }));
}

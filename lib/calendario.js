// Preço por data (1 busca por rota e mês) e comparação de saídas do Brasil, com cache de 24h
import { calendario } from './serpapi.js';

const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const DIA = 864e5;
// Principais saídas do Brasil: cada uma custa 1 busca
export const SAIDAS = [['Rio de Janeiro', 'GIG,SDU'], ['São Paulo', 'GRU,CGH,VCP'], ['Brasília', 'BSB'], ['Belo Horizonte', 'CNF'],
  ['Salvador', 'SSA'], ['Recife', 'REC'], ['Fortaleza', 'FOR'], ['Porto Alegre', 'POA']];

export function periodo(mes, hoje = new Date()) {
  const [a, m] = mes.split('-').map(Number);
  const iso = d => new Date(d).toISOString().slice(0, 10);
  const inicio = iso(Math.max(Date.UTC(a, m - 1, 1), +hoje + DIA)), fim = iso(Date.UTC(a, m, 0));
  return inicio <= fim ? { inicio, fim } : null;
}

export async function lerCalendario(db, { origem, destino, mes, noites, ida, datas: intervalo }, hoje = new Date()) {
  const chave = `cal|${origem}|${destino}|${ida || (intervalo ? intervalo.inicio + '_' + intervalo.fim : mes)}|${ida ? 'volta' : noites}`;
  const [guardado] = ok(await db.from('vitrine').select('*').eq('chave', chave));
  if (guardado && hoje - new Date(guardado.atualizado_em) < DIA) return guardado.dados[0];
  // Escolhida a ida, consulta as voltas dos 30 dias seguintes
  const datas = ida ? { inicio: ida, fim: new Date(Date.parse(ida) + 30 * DIA).toISOString().slice(0, 10), fixa: true } : intervalo || periodo(mes, hoje);
  if (!datas) return { origem, destino, precos: [] };
  let de = origem, para = destino, resposta;
  try { resposta = await calendario({ origem: de, destino: para, ...datas, noites }); }
  catch (e) {
    // Se a consulta com vários aeroportos falhar, tenta só o principal de cada lado
    if (!/,/.test(origem + destino) || /acabaram|limit/i.test(e.message)) throw e;
    [de, para] = [origem, destino].map(c => c.split(',')[0]);
    resposta = await calendario({ origem: de, destino: para, ...datas, noites });
  }
  const resultado = { origem: de, destino: para, ...resposta };
  ok(await db.from('vitrine').upsert({ chave, dados: [resultado], atualizado_em: hoje.toISOString() }));
  return resultado;
}

export async function compararSaidas(db, { destino, mes, noites }, hoje = new Date()) {
  const respostas = await Promise.allSettled(SAIDAS.map(async ([cidade, origem]) => {
    const r = await lerCalendario(db, { origem, destino, mes, noites }, hoje);
    const menor = r.precos.reduce((a, b) => (!a || b.preco < a.preco ? b : a), null);
    return menor && { cidade, origem: r.origem, destino: r.destino, ...menor, link: r.link };
  }));
  const saidas = respostas.filter(r => r.status === 'fulfilled' && r.value).map(r => r.value).sort((a, b) => a.preco - b.preco);
  const falhas = respostas.filter(r => r.status === 'rejected');
  if (!saidas.length && falhas.length) throw falhas[0].reason;
  return { saidas, semResposta: SAIDAS.length - saidas.length };
}

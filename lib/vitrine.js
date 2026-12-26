import { explorar } from './serpapi.js';
import { datasDoMes } from './regras.js';

const HORAS = 24;
const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

// Mês padrão dos "procurados": 3 meses à frente (o Google só cobre os próximos 6)
export const mesPadrao = (hoje = new Date()) => ((hoje.getUTCMonth() + 3) % 12) + 1;

// O Google só aceita "mês" até 5 meses à frente. Depois disso, consulta datas fixas:
// 2º sábado do mês, 7 noites
export function datasDeReferencia(mes, hoje = new Date()) {
  const atual = hoje.getUTCMonth() + 1;
  if (!mes || (mes - atual + 12) % 12 <= 5) return undefined;
  const ano = hoje.getUTCFullYear() + (mes < atual ? 1 : 0);
  return datasDoMes(`${ano}-${String(mes).padStart(2, '0')}`, 7, hoje)[0];
}

// Guarda o resultado por 24h para não gastar busca a cada visita
export async function lerVitrine(db, tipo, mes, { origem = process.env.ORIGEM || 'GIG,SDU', escopo = 'nacional', horas = HORAS } = {}, hoje = new Date()) {
  const nacional = escopo === 'nacional';
  const chave = `${tipo}|${mes}|${origem}|${escopo}`;
  const [guardado] = ok(await db.from('vitrine').select('*').eq('chave', chave));
  if (guardado && hoje - new Date(guardado.atualizado_em) < horas * 36e5) return guardado;
  try {
    let itens = await explorar({ origem, mes, datas: datasDeReferencia(mes, hoje), nacional });
    itens = itens.filter(i => /^bra[sz]il$/i.test(i.pais || '') === nacional);
    if (tipo === 'baratos') itens = itens.sort((a, b) => a.preco - b.preco);
    const novo = { chave, dados: itens.slice(0, 12), atualizado_em: hoje.toISOString() };
    ok(await db.from('vitrine').upsert(novo));
    return novo;
  } catch (e) {
    if (guardado) return guardado; // sem cota ou fora do ar: mostra o último
    throw e;
  }
}

import { mediana } from './regras.js';

async function serp(params) {
  const q = new URLSearchParams({ ...params, api_key: process.env.SERPAPI_KEY });
  const r = await fetch(`https://serpapi.com/search.json?${q}`, { signal: AbortSignal.timeout(20000) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.error) throw new Error(`SerpApi: ${d.error || r.status}`);
  return d;
}

// Menor preço ida e volta para 2 adultos (1 busca)
export async function buscarVoo({ origem, destino, ida, volta }) {
  const d = await serp({ engine: 'google_flights', departure_id: origem, arrival_id: destino,
    outbound_date: ida, return_date: volta, type: '1', adults: '2', currency: 'BRL', hl: 'pt', gl: 'br' });
  const voos = [...(d.best_flights || []), ...(d.other_flights || [])].filter(v => Number.isFinite(v.price));
  if (!voos.length) return null;
  const v = voos.reduce((a, b) => (b.price < a.price ? b : a));
  return { preco: v.price, companhia: v.flights?.[0]?.airline || 'não informada' };
}

// Referência de hotel: mediana do total da estadia, 2 adultos (1 busca)
export async function buscarHotel({ cidade, ida, volta }) {
  const d = await serp({ engine: 'google_hotels', q: `hotéis em ${cidade}`, check_in_date: ida,
    check_out_date: volta, adults: '2', currency: 'BRL', hl: 'pt', gl: 'br' });
  return mediana((d.properties || []).map(p => p.total_rate?.extracted_lowest).filter(Number.isFinite));
}

// Interesse médio no mês escolhido, nos últimos 5 anos (1 busca, até 5 cidades)
export async function buscarInteresse(cidades, mes) {
  const d = await serp({ engine: 'google_trends', data_type: 'TIMESERIES', q: cidades.join(','),
    geo: 'BR', date: 'today 5-y', hl: 'pt' });
  const numeroMes = Number(mes.split('-')[1]);
  const pontos = (d.interest_over_time?.timeline_data || [])
    .filter(p => new Date(Number(p.timestamp) * 1000).getUTCMonth() + 1 === numeroMes);
  return cidades.map((cidade, i) => {
    const v = pontos.map(p => p.values?.[i]?.extracted_value).filter(Number.isFinite);
    return { cidade, interesse: v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : 0 };
  });
}

import { mediana } from './regras.js';

async function serp(params) {
  const q = new URLSearchParams({ ...params, api_key: process.env.SERPAPI_KEY });
  const r = await fetch(`https://serpapi.com/search.json?${q}`, { signal: AbortSignal.timeout(20000) });
  const d = await r.json().catch(() => ({}));
  if (/run out of searches/i.test(d.error || '')) throw new Error('Acabaram as buscas de preço do plano deste mês (SerpApi).');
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

// Lista de voos para a busca da tela (1 busca). O preço é o total dos passageiros informados.
export async function listarVoos({ origem, destino, ida, volta, adultos = 1 }) {
  const d = await serp({ engine: 'google_flights', departure_id: origem, arrival_id: destino, outbound_date: ida,
    ...(volta ? { return_date: volta, type: '1' } : { type: '2' }),
    adults: String(adultos), currency: 'BRL', hl: 'pt', gl: 'br' });
  const voos = [...(d.best_flights || []), ...(d.other_flights || [])]
    .filter(v => Number.isFinite(v.price)).sort((a, b) => a.price - b.price).slice(0, 8)
    .map(v => ({ preco: v.price, companhia: v.flights?.[0]?.airline || 'não informada', logo: v.airline_logo || v.flights?.[0]?.airline_logo,
      saida: v.flights?.[0]?.departure_airport?.time, chegada: v.flights?.at(-1)?.arrival_airport?.time,
      de: v.flights?.[0]?.departure_airport?.id, para: v.flights?.at(-1)?.arrival_airport?.id,
      escalas: Math.max((v.flights?.length || 1) - 1, 0) }));
  return { voos, link: d.search_metadata?.google_flights_url, nivel: d.price_insights?.price_level || null };
}

// Destinos a partir da origem, com foto e preço para 1 adulto (1 busca). mes = 0: próximos 6 meses
export async function explorar({ origem, mes = 0, datas, nacional = false }) {
  const d = await serp({ engine: 'google_travel_explore', departure_id: origem,
    ...(datas ? { outbound_date: datas.ida, return_date: datas.volta } : { month: String(mes) }),
    ...(nacional ? { arrival_area_id: '/m/015fr' } : {}), // Brasil
    adults: '1', currency: 'BRL', hl: 'pt', gl: 'br' });
  return (d.destinations || []).filter(x => Number.isFinite(x.flight_price)).map(x => ({
    nome: x.name, pais: x.country, foto: x.thumbnail, aeroporto: x.destination_airport?.code,
    ida: x.start_date || datas?.ida, volta: x.end_date || datas?.volta || null, preco: x.flight_price, companhia: x.airline, link: x.link }));
}

// Menor preço de cada data de ida no período, 1 adulto (1 busca). noites = 0: só ida
// Com fixa = true, a ida é `inicio` e cada preço é de uma data de volta
export async function calendario({ origem, destino, inicio, fim, noites, fixa }) {
  const d = await serp({ engine: 'google_flights_calendar', departure_id: origem, arrival_id: destino,
    date_range_start: inicio, date_range_end: fim,
    ...(fixa ? { type: '1', fixed_outbound_date: 'true' } : noites ? { type: '1', round_trip_days: String(noites) } : { type: '2' }),
    adults: '1', currency: 'BRL', hl: 'pt', gl: 'br' });
  const precos = (d.prices || []).filter(p => Number.isFinite(p.price) && p.outbound_date >= inicio && p.outbound_date <= fim)
    .map(p => ({ ida: p.outbound_date, volta: p.return_date || null, preco: p.price }));
  return { precos, link: d.search_metadata?.google_flights_calendar_url };
}

// Voos diretos por aeroporto (base Jonty/airline-route-data, atualizada semanalmente).
// Lida direto da fonte e guardada em memória por 24h; não gasta buscas de preço.
const FONTE = 'https://raw.githubusercontent.com/Jonty/airline-route-data/main/airline_routes.json';
let guardada, quando = 0;

export async function carregarRotas() {
  if (guardada && Date.now() - quando < 864e5) return guardada;
  try {
    const r = await fetch(FONTE, { signal: AbortSignal.timeout(45000) });
    if (!r.ok) throw new Error('erro ' + r.status);
    guardada = await r.json(); quando = Date.now();
  } catch (e) {
    if (!guardada) throw new Error('Não consegui carregar a base de rotas: ' + e.message);
  }
  return guardada;
}

const ponto = a => ({ cod: a.iata, cidade: a.city_name || a.name, pais: a.country_code, lat: Number(a.latitude), lon: Number(a.longitude) });

// origens e alvos: listas de códigos. Sem voo direto até o alvo, sugere 1 conexão.
export function montarRotas(base, origens, alvos = []) {
  const saidas = origens.filter(c => base[c]);
  const destinos = new Map();
  for (const de of saidas) for (const r of base[de].routes) {
    const a = base[r.iata];
    if (!a || origens.includes(r.iata)) continue;
    const d = destinos.get(r.iata) || { ...ponto(a), de, km: r.km, min: r.min, cias: [] };
    d.cias = [...new Set([...d.cias, ...r.carriers.map(c => c.name)])];
    destinos.set(r.iata, d);
  }
  const conexoes = [];
  if (alvos.length && !alvos.some(c => destinos.has(c))) {
    for (const [cod, d] of destinos) for (const r of base[cod].routes) {
      if (alvos.includes(r.iata) && base[r.iata]) conexoes.push({ via: ponto(base[cod]), de: d.de, para: ponto(base[r.iata]),
        km: d.km + r.km, min: d.min + r.min, cias1: d.cias, cias2: r.carriers.map(c => c.name) });
    }
  }
  // Uma linha por cidade de parada, a de menor distância
  const porParada = new Map();
  for (const c of conexoes.sort((a, b) => a.km - b.km)) if (!porParada.has(c.via.cod)) porParada.set(c.via.cod, c);
  return { origens: saidas.map(c => ponto(base[c])), destinos: [...destinos.values()].sort((a, b) => a.km - b.km),
    conexoes: [...porParada.values()].slice(0, 30) };
}

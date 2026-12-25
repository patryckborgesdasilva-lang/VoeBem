// Regras do radar (funções puras, testáveis)
export const MIN_LEITURAS = 10, QUEDA = 0.10, JANELA_DIAS = 14, MAX_DESTINOS = 3;

export function mediana(v) {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// 2º e 3º sábados do mês (mes = 'AAAA-MM'), ignorando datas passadas
export function datasDoMes(mes, noites, hoje = new Date()) {
  const [a, m] = mes.split('-').map(Number);
  const primeiroSabado = 1 + ((6 - new Date(Date.UTC(a, m - 1, 1)).getUTCDay() + 7) % 7);
  return [1, 2].map(n => {
    const ida = new Date(Date.UTC(a, m - 1, primeiroSabado + 7 * n));
    const volta = new Date(ida); volta.setUTCDate(volta.getUTCDate() + noites);
    return { ida: iso(ida), volta: iso(volta) };
  }).filter(d => d.ida > iso(hoje));
}
export const iso = d => d.toISOString().slice(0, 10);

export function emQueda(preco, historico) {
  if (historico.length < MIN_LEITURAS) return false;
  return preco <= mediana(historico) * (1 - QUEDA);
}

export const precoVenda = (custo, margemPct) => Math.round(custo * (1 + margemPct / 100) * 100) / 100;

// Ofertas válidas, do mesmo destino e mês, que ficam <= voo + hotel já com a margem
export function ofertasQueValem({ ofertas, destino, voo, hotel, margemPct, hoje }) {
  if (!voo || !hotel) return [];
  return ofertas.filter(o =>
    o.aeroporto === destino.aeroporto &&
    o.data_ida?.startsWith(destino.mes) &&
    o.validade >= hoje &&
    // duração parecida, para a comparação ser justa
    (!o.data_volta || Math.abs((Date.parse(o.data_volta) - Date.parse(o.data_ida)) / 864e5 - destino.noites) <= 1) &&
    precoVenda(o.preco_total, margemPct) <= voo + hotel);
}

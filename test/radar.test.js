import { lerCalendario, compararSaidas } from '../lib/calendario.js';
import { montarRotas } from '../lib/rotas.js';
import { melhorCombinacao, compararParadas, escolherParadas } from '../lib/paradas.js';
import { lerDicas, mensagemDoDia } from '../lib/dicas.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { datasDoMes, emQueda, ofertasQueValem, mediana } from '../lib/regras.js';
import { rodarRadar } from '../lib/radar.js';
import { bancoFalso } from './falso.js';
import { lerVitrine, datasDeReferencia } from '../lib/vitrine.js';
import { listarVoos } from '../lib/serpapi.js';

test('regras', () => {
  assert.equal(mediana([3, 1, 2]), 2);
  assert.deepEqual(datasDoMes('2027-07', 5, new Date('2026-12-25'))[0], { ida: '2027-07-10', volta: '2027-07-15' });
  assert.equal(datasDoMes('2026-01', 5, new Date('2026-12-25')).length, 0);
  assert.equal(emQueda(900, Array(10).fill(1000)), true);
  assert.equal(emQueda(950, Array(10).fill(1000)), false);
  assert.equal(emQueda(500, Array(9).fill(1000)), false);
  const base = { destino: { aeroporto: 'POA', mes: '2027-07' }, voo: 1500, hotel: 1500, margemPct: 10, hoje: '2026-12-25' };
  const o = { aeroporto: 'POA', data_ida: '2027-07-10', validade: '2027-01-30', preco_total: 2700 };
  assert.equal(ofertasQueValem({ ...base, ofertas: [o] }).length, 1);
  assert.equal(ofertasQueValem({ ...base, ofertas: [{ ...o, preco_total: 2800 }] }).length, 0);
  assert.equal(ofertasQueValem({ ...base, ofertas: [{ ...o, validade: '2026-12-01' }] }).length, 0);
});

test('radar: busca só voos e alerta queda', async () => {
  let preco = 1500; const chamadas = [];
  globalThis.fetch = async url => {
    chamadas.push(new URL(url).searchParams.get('engine'));
    return { ok: true, json: async () => ({ best_flights: [{ price: preco, flights: [{ airline: 'Teste' }] }] }) };
  };
  const db = bancoFalso({ destinos: [{ id: 'd1', cidade: 'Gramado', aeroporto: 'POA', mes: '2027-07', noites: 5, aprovado: true }] });
  const dia = n => new Date(Date.UTC(2026, 11, 1 + n, 9));
  const r1 = await rodarRadar(db, dia(0));
  assert.deepEqual([r1.buscas, r1.alertas, r1.erros.length], [2, 0, 0]);
  for (let n = 1; n < 11; n++) await rodarRadar(db, dia(n));
  preco = 1200;
  await rodarRadar(db, dia(11));
  assert.ok(db.dados.alertas_radar.some(a => a.tipo === 'voo'));
  assert.ok(chamadas.every(c => c === 'google_flights'));
});

test('vitrine guarda por 24h e só ida usa type 2', async () => {
  const urls = [];
  globalThis.fetch = async url => { urls.push(new URL(url).searchParams); return { ok: true, json: async () => ({
    destinations: [{ name: 'B', country: 'Brasil', flight_price: 900 }, { name: 'A', country: 'Brasil', flight_price: 300 }, { name: 'C', country: 'Peru', flight_price: 100 }], best_flights: [] }) }; };
  const db = bancoFalso(), agora = new Date('2026-12-26T12:00:00Z');
  const v = await lerVitrine(db, 'baratos', 0, {}, agora);
  assert.equal(v.dados[0].nome, 'A');
  await lerVitrine(db, 'baratos', 0, {}, new Date('2026-12-26T20:00:00Z'));
  assert.equal(urls.length, 1);
  assert.equal(urls[0].get('arrival_area_id'), '/m/015fr');
  const fora = await lerVitrine(db, 'baratos', 0, { origem: 'REC', escopo: 'internacional' }, agora);
  assert.deepEqual(fora.dados.map(d => d.nome), ['C']);
  assert.equal(urls[1].get('departure_id'), 'REC');
  urls.splice(1, 1);
  await listarVoos({ origem: 'GIG', destino: 'POA', ida: '2027-06-12' });
  assert.equal(urls[1].get('type'), '2');
  assert.equal(urls[1].has('return_date'), false);
});

test('meses além de 5 usam datas fixas', () => {
  const hoje = new Date('2026-12-26T12:00:00Z');
  assert.equal(datasDeReferencia(5, hoje), undefined);
  assert.equal(datasDeReferencia(12, hoje), undefined);
  assert.deepEqual(datasDeReferencia(6, hoje), { ida: '2027-06-12', volta: '2027-06-19' });
});

test('dicas: preço recente, janela de compra e sem repetir destino', async () => {
  const hoje = new Date('2027-01-01T12:00:00Z');
  const item = (nome, preco, ida) => ({ nome, preco, ida, volta: ida, companhia: 'Gol' });
  const db = bancoFalso({ vitrine: [
    { chave: 'baratos|0|GIG,SDU|nacional', atualizado_em: '2027-01-01T09:00:00Z', dados: [item('Longe', 300, '2027-05-01'), item('Na janela', 500, '2027-02-10'), item('Passou', 100, '2026-12-01')] },
    { chave: 'procurados|4|GIG,SDU|nacional', atualizado_em: '2027-01-01T09:00:00Z', dados: [item('Na janela', 450, '2027-02-11')] },
    { chave: 'baratos|0|GRU|nacional', atualizado_em: '2027-01-01T09:00:00Z', dados: [item('Outra origem', 50, '2027-02-10')] },
    { chave: 'baratos|0|GIG,SDU|internacional', atualizado_em: '2026-12-20T09:00:00Z', dados: [item('Velho', 900, '2027-05-01')] },
  ] });
  const { itens } = await lerDicas(db, 'GIG,SDU', hoje);
  assert.deepEqual(itens.map(d => [d.nome, d.preco, d.momento]), [['Na janela', 450, 'agora'], ['Longe', 300, 'antecipado']]);
});

test('mensagem do dia: lista e anúncio pronto', () => {
  const t = mensagemDoDia([{ nome: 'Vitória', preco: 332, ida: '2027-02-25', volta: '2027-03-03', companhia: 'LATAM', escopo: 'nacional', momento: 'agora' }], 'Rio de Janeiro', new Date('2026-12-26T12:00:00Z'));
  assert.match(t, /Vitória: R\$ 332 \(Anuncie agora\)/);
  assert.match(t, /25\/02\/2027 a 03\/03\/2027/);
  assert.equal(mensagemDoDia([], 'Rio'), null);
});

test('calendário: uma busca por rota, cache de 24h e saídas em ordem de preço', async () => {
  const original = globalThis.fetch, hoje = new Date('2027-01-10T12:00:00Z');
  let buscas = 0;
  globalThis.fetch = async url => {
    buscas++;
    const de = new URL(url).searchParams.get('departure_id');
    return { ok: true, json: async () => ({ prices: [{ outbound_date: '2027-03-05', return_date: '2027-03-12', price: de.length * 100 }, { outbound_date: '2027-04-01', price: 1 }] }) };
  };
  try {
    const db = bancoFalso();
    const rota = { origem: 'GIG,SDU', destino: 'PEK', mes: '2027-03', noites: 7 };
    assert.deepEqual((await lerCalendario(db, rota, hoje)).precos, [{ ida: '2027-03-05', volta: '2027-03-12', preco: 700 }]);
    await lerCalendario(db, rota, hoje);
    assert.equal(buscas, 1);
    const { saidas } = await compararSaidas(db, { destino: 'PEK', mes: '2027-03', noites: 7 }, hoje);
    assert.equal(buscas, 8);
    assert.equal(saidas[0].preco, 300);
  } finally { globalThis.fetch = original; }
});

test('calendário de volta: ida fixa e voltas em até 30 dias', async () => {
  const original = globalThis.fetch;
  let q;
  globalThis.fetch = async url => { q = new URL(url).searchParams; return { ok: true, json: async () => ({ prices: [{ outbound_date: '2027-03-02', return_date: '2027-03-09', price: 8471 }] }) }; };
  try {
    const r = await lerCalendario(bancoFalso(), { origem: 'GIG', destino: 'PEK', mes: '2027-03', noites: 7, ida: '2027-03-02' }, new Date('2027-01-10T12:00:00Z'));
    assert.equal(q.get('fixed_outbound_date'), 'true');
    assert.equal(q.get('round_trip_days'), null);
    assert.equal(q.get('date_range_end'), '2027-04-01');
    assert.equal(r.precos[0].volta, '2027-03-09');
  } finally { globalThis.fetch = original; }
});

test('rotas: junta aeroportos da origem e acha 1 conexão', () => {
  const ap = (iata, routes) => ({ iata, name: iata, city_name: iata, country_code: 'BR', latitude: '1', longitude: '2', routes });
  const rota = (iata, cia, km) => ({ iata, km, min: 60, carriers: [{ name: cia }] });
  const base = { GIG: ap('GIG', [rota('DXB', 'Emirates', 100)]), SDU: ap('SDU', [rota('CGH', 'Gol', 10)]), DXB: ap('DXB', [rota('PEK', 'Air China', 50)]), CGH: ap('CGH', []), PEK: ap('PEK', []) };
  const r = montarRotas(base, ['GIG', 'SDU'], ['PEK']);
  assert.deepEqual(r.destinos.map(d => d.cod), ['CGH', 'DXB']);
  assert.deepEqual(r.conexoes.map(c => [c.de, c.via.cod, c.km]), [['GIG', 'DXB', 150]]);
  assert.equal(montarRotas(base, ['GIG'], ['DXB']).conexoes.length, 0);
});

test('paradas: menor soma respeitando os dias na cidade', () => {
  const p = (ida, preco) => ({ ida, preco });
  const c = melhorCombinacao([p('2027-03-01', 3000), p('2027-03-10', 2000)], [p('2027-03-10', 100), p('2027-03-15', 1500), p('2027-04-20', 10)], 1, 20);
  assert.deepEqual([c.total, c.dias, c.ida1, c.ida2], [3100, 9, '2027-03-01', '2027-03-10']);
  assert.equal(melhorCombinacao([p('2027-03-01', 1)], [p('2027-03-05', 1)], 20, 30), null);
});

test('3 mais baratos: qualquer mês usa 1 busca e ordena', async () => {
  const original = globalThis.fetch;
  let buscas = 0;
  globalThis.fetch = async () => { buscas++; return { ok: true, json: async () => ({ prices: [900, 500, 700, 600].map((price, i) => ({ outbound_date: `2027-02-0${i + 1}`, price })) }) }; };
  try {
    const r = await compararParadas(bancoFalso(), { origem: 'GIG', destino: 'PEK' }, new Date('2027-01-10T12:00:00Z'));
    assert.equal(buscas, 1);
    assert.deepEqual(r.melhores.map(m => m.total), [500, 600, 700]);
    assert.equal(escolherParadas(['ZZZ', 'DOH'].map(cod => ({ de: 'GIG', via: { cod }, para: { cod: 'PEK' } })), 1)[0].via, 'DOH');
  } finally { globalThis.fetch = original; }
});

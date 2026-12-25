import test from 'node:test';
import assert from 'node:assert/strict';
import { datasDoMes, emQueda, ofertasQueValem, mediana } from '../lib/regras.js';
import { rodarRadar } from '../lib/radar.js';
import { bancoFalso } from './falso.js';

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

test('radar: busca, grava, alerta uma vez e reaproveita hotel', async () => {
  let preco = 1500; const chamadas = [];
  globalThis.fetch = async url => {
    const q = new URL(url).searchParams; chamadas.push(q.get('engine'));
    return { ok: true, json: async () => q.get('engine') === 'google_flights'
      ? { best_flights: [{ price: preco, flights: [{ airline: 'Teste' }] }] }
      : { properties: [{ total_rate: { extracted_lowest: 1500 } }] } };
  };
  const db = bancoFalso({
    destinos: [{ id: 'd1', cidade: 'Gramado', aeroporto: 'POA', mes: '2027-07', noites: 5, aprovado: true }],
    ofertas: [{ id: 'o1', operadora: 'X', aeroporto: 'POA', data_ida: '2027-07-10', validade: '2027-03-01', preco_total: 2500 }],
  });
  const dia = n => new Date(Date.UTC(2026, 11, 1 + n, 9));
  const r1 = await rodarRadar(db, dia(0));
  assert.deepEqual([r1.buscas, r1.alertas, r1.erros.length], [4, 1, 0]);
  for (let n = 1; n < 11; n++) await rodarRadar(db, dia(n));
  preco = 1200;
  const r = await rodarRadar(db, dia(11));
  assert.ok(db.dados.alertas_radar.some(a => a.tipo === 'voo'));
  assert.equal(r.erros.length, 0);
  assert.ok(chamadas.filter(c => c === 'google_hotels').length <= 4);
});

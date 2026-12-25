import { buscarVoo, buscarHotel } from './serpapi.js';
import { enviarWhatsApp } from './whatsapp.js';
import { datasDoMes, emQueda, ofertasQueValem, precoVenda, iso, mediana, JANELA_DIAS, MAX_DESTINOS } from './regras.js';

const reais = v => `R$ ${Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

export async function rodarRadar(db, hoje = new Date()) {
  const margem = Number(process.env.MARGEM_PCT || 10);
  const origem = process.env.ORIGEM || 'GIG,SDU';
  const dia = iso(hoje), desde = new Date(hoje - JANELA_DIAS * 864e5).toISOString();
  const destinos = ok(await db.from('destinos').select('*').eq('aprovado', true).order('criado_em').limit(MAX_DESTINOS));
  const ofertas = ok(await db.from('ofertas').select('*').gte('validade', dia));
  const resumo = { buscas: 0, alertas: 0, erros: [] };

  for (const destino of destinos) {
    for (const { ida, volta } of datasDoMes(destino.mes, destino.noites, hoje)) {
      try {
        const chave = q => q.eq('destino_id', destino.id).eq('data_ida', ida).eq('data_volta', volta);
        const antigas = ok(await chave(db.from('cotacoes').select('*')).gte('criado_em', desde));
        const voo = await buscarVoo({ origem, destino: destino.aeroporto, ida, volta });
        resumo.buscas++;
        if (!voo) continue;

        // Hotel: no máximo uma busca por semana
        let hotel = antigas.filter(c => c.hotel_novo && hoje - new Date(c.criado_em) < 7 * 864e5).at(-1)?.hotel;
        let hotelNovo = false;
        if (!hotel) {
          hotel = await buscarHotel({ cidade: destino.cidade, ida, volta });
          resumo.buscas++; hotelNovo = true;
        }
        ok(await db.from('cotacoes').insert({ destino_id: destino.id, data_ida: ida, data_volta: volta,
          voo: voo.preco, companhia: voo.companhia, hotel, hotel_novo: hotelNovo, criado_em: hoje.toISOString() }));

        const historico = antigas.map(c => Number(c.voo));
        if (emQueda(voo.preco, historico)) {
          await alertar(db, resumo, hoje, { chave: `voo|${destino.id}|${ida}`, tipo: 'voo', destino_id: destino.id, preco: voo.preco,
            texto: `✈️ ${destino.cidade}: voo caiu para ${reais(voo.preco)} (2 pessoas, ida ${br(ida)}, volta ${br(volta)}, ${voo.companhia}). Mediana recente: ${reais(mediana(historico))}. Confirme o preço antes de anunciar.` });
        }
        for (const o of ofertasQueValem({ ofertas, destino, voo: voo.preco, hotel, margemPct: margem, hoje: dia })) {
          const venda = precoVenda(o.preco_total, margem);
          await alertar(db, resumo, hoje, { chave: `pacote|${o.id}`, tipo: 'pacote', destino_id: destino.id, preco: venda,
            texto: `🔥 ${destino.cidade}: pacote ${o.operadora} por ${reais(venda)} (2 pessoas), mercado ${reais(voo.preco + hotel)}, margem ${reais(venda - o.preco_total)}. Confirmar até ${br(o.validade)}.` });
        }
      } catch (e) {
        resumo.erros.push(`${destino.cidade} ${ida}: ${e.message}`);
      }
    }
  }
  return resumo;
}

const br = d => d.split('-').reverse().join('/');

// Não repete o mesmo alerta em 3 dias, a não ser que o preço baixe
async function alertar(db, resumo, hoje, alerta) {
  const recentes = ok(await db.from('alertas_radar').select('preco').eq('chave', alerta.chave)
    .gte('criado_em', new Date(hoje - 3 * 864e5).toISOString()));
  if (recentes.some(r => Number(r.preco) <= alerta.preco)) return;
  ok(await db.from('alertas_radar').insert({ ...alerta, situacao: 'novo', criado_em: hoje.toISOString() }));
  resumo.alertas++;
  try { await enviarWhatsApp(alerta.texto); } catch (e) { resumo.erros.push(e.message); }
}

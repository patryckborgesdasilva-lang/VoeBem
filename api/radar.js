import supabase from '../lib/supabase.js';
import { autorizado } from '../lib/auth.js';
import { rodarRadar } from '../lib/radar.js';
import { buscarInteresse, listarVoos } from '../lib/serpapi.js';
import { lerVitrine, mesPadrao } from '../lib/vitrine.js';
import { enviarWhatsApp } from '../lib/whatsapp.js';
import { lerDicas, enviarDicas, textoAnuncio } from '../lib/dicas.js';
import { lerCalendario, compararSaidas, periodo } from '../lib/calendario.js';
import { carregarRotas, montarRotas } from '../lib/rotas.js';
import { compararParadas } from '../lib/paradas.js';
import { extrairOferta } from '../lib/extrair.js';

const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const exige = (c, msg) => { if (!c) { const e = new Error(msg); e.status = 400; throw e; } };
const DATA = /^\d{4}-\d{2}-\d{2}$/;

const IATA = /^[A-Z]{3}(,[A-Z]{3}){0,3}$/;

const mesValido = (mes, noites) => {
  exige(/^\d{4}-(0[1-9]|1[0-2])$/.test(mes || '') && periodo(mes) && new Date(`${mes}-01`) - Date.now() < 366 * 864e5, 'Escolha um mês dos próximos 12.');
  exige(Number.isInteger(noites) && noites >= 0 && noites <= 30, 'Use de 1 a 30 noites.');
};

const acoes = {
  async paradas({ origem, destino, mes, min, max, paradas }) {
    const um = c => /^[A-Z]{3}$/.test(c || '');
    exige(IATA.test(origem || '') && IATA.test(destino || ''), 'Escolha origem e destino na lista.');
    mesValido(mes, 0);
    exige(Number.isInteger(min) && Number.isInteger(max) && min >= 1 && max >= min && max <= 60, 'Use de 1 a 60 dias na parada.');
    exige(Array.isArray(paradas) && paradas.length >= 1 && paradas.length <= 6 && paradas.every(p => um(p?.de) && um(p.via) && um(p.para)), 'Marque de 1 a 6 cidades de parada.');
    return compararParadas(supabase, { origem, destino, mes, min, max, paradas: paradas.map(({ de, via, para }) => ({ de, via, para })) });
  },
  async rotas({ origem, destino }) {
    exige(IATA.test(origem || '') && (!destino || IATA.test(destino)), 'Escolha os aeroportos na lista.');
    return montarRotas(await carregarRotas(), origem.split(','), destino ? destino.split(',') : []);
  },
  async calendario({ origem, destino, mes, noites, ida }) {
    exige(IATA.test(origem || '') && IATA.test(destino || ''), 'Escolha origem e destino na lista.');
    mesValido(mes, Number(noites));
    exige(!ida || (DATA.test(ida) && ida.startsWith(mes) && ida > new Date().toISOString().slice(0, 10)), 'Escolha uma data de ida futura.');
    return lerCalendario(supabase, { origem, destino, mes, noites: Number(noites), ida });
  },
  async saidas({ destino, mes, noites }) {
    exige(IATA.test(destino || ''), 'Escolha o destino na lista.');
    mesValido(mes, Number(noites));
    return compararSaidas(supabase, { destino, mes, noites: Number(noites) });
  },
  async buscar({ origem, destino, ida, volta }) {
    const hoje = new Date().toISOString().slice(0, 10);
    exige(IATA.test(origem || '') && IATA.test(destino || ''), 'Escolha origem e destino.');
    exige(DATA.test(ida || '') && ida >= hoje && (!volta || (DATA.test(volta) && volta >= ida)), 'Confira as datas.');
    // 2 buscas: uma para 1 pessoa e outra para 2
    const [um, dois] = await Promise.all([1, 2].map(adultos => listarVoos({ origem, destino, ida, volta, adultos })));
    return { um, dois };
  },
  async vitrine({ mes, origem = process.env.ORIGEM || 'GIG,SDU', escopo = 'nacional', nome = '' }) {
    const m = Number(mes) || mesPadrao();
    exige(Number.isInteger(m) && m >= 1 && m <= 12, 'Mês inválido.');
    exige(IATA.test(origem), 'Escolha uma origem da lista.');
    exige(['nacional', 'internacional'].includes(escopo), 'Tipo de viagem inválido.');
    // Uma lista com erro não derruba a outra
    const [procurados, baratos] = (await Promise.allSettled([
      lerVitrine(supabase, 'procurados', m, { origem, escopo }), lerVitrine(supabase, 'baratos', 0, { origem, escopo }),
    ])).map(r => r.status === 'fulfilled' ? r.value : (console.error(r.reason), { dados: [], erro: r.reason.message }));
    const dicas = await lerDicas(supabase, origem).catch(e => (console.error(e), { atualizado: null, itens: [] }));
    dicas.itens = dicas.itens.map(d => ({ ...d, texto: textoAnuncio(d, String(nome).slice(0, 60) || origem) }));
    return { mes: m, procurados, baratos, dicas };
  },
  async destino({ cidade, aeroporto, mes, noites }) {
    exige(cidade && /^[A-Za-z]{3}$/.test(aeroporto || '') && /^\d{4}-\d{2}$/.test(mes || ''), 'Informe cidade, aeroporto (3 letras) e mês.');
    ok(await supabase.from('destinos').insert({ cidade, aeroporto: aeroporto.toUpperCase(), mes, noites: Number(noites) || 5, aprovado: true }));
  },
  async remover_destino({ id }) { ok(await supabase.from('destinos').update({ aprovado: false }).eq('id', id)); },
  async sugerir({ cidades, mes }) {
    const lista = String(cidades || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 5);
    exige(lista.length && /^\d{4}-\d{2}$/.test(mes || ''), 'Informe até 5 cidades e o mês.');
    const interesse = await buscarInteresse(lista, mes);
    const leads = ok(await supabase.from('leads').select('destino'));
    const total = leads.length;
    return interesse.map(i => {
      const pedidos = leads.filter(l => l.destino?.toLowerCase() === i.cidade.toLowerCase()).length;
      const nota = total ? Math.round(i.interesse * 0.5 + (pedidos / total) * 100 * 0.5) : i.interesse;
      return { ...i, pedidos, nota };
    }).sort((a, b) => b.nota - a.nota);
  },
  async ler_oferta({ texto }) { exige(texto, 'Cole o texto do tarifário.'); return extrairOferta(texto); },
  async oferta(o) {
    exige(o.operadora && /^[A-Za-z]{3}$/.test(o.aeroporto || '') && Number(o.preco_total) > 0
      && DATA.test(o.data_ida || '') && DATA.test(o.validade || ''), 'Preencha operadora, aeroporto, ida, preço e validade.');
    ok(await supabase.from('ofertas').insert({ operadora: o.operadora, aeroporto: o.aeroporto.toUpperCase(),
      data_ida: o.data_ida, data_volta: o.data_volta || null, preco_total: Number(o.preco_total), validade: o.validade, regras: o.regras || null }));
  },
  async situacao({ id, situacao }) {
    exige(['confirmado', 'publicado', 'descartado'].includes(situacao), 'Situação inválida.');
    ok(await supabase.from('alertas_radar').update({ situacao }).eq('id', id));
  },
  async lead({ nome, destino, mes, comprou }) {
    exige(nome && destino, 'Informe nome e destino.');
    ok(await supabase.from('leads').insert({ nome, destino, mes: mes || null, comprou: !!comprou }));
  },
  async whatsapp() {
    const enviado = await enviarDicas(supabase, async texto => { exige(await enviarWhatsApp(texto), 'WhatsApp ainda não configurado na Vercel.'); return true; });
    exige(enviado, 'Ainda não há dicas recentes saindo do Rio. Atualize a página e tente de novo.');
  },
  async rodar() { return rodarRadar(supabase); },
};

export default async function handler(req, res) {
  if (!autorizado(req, process.env.ADMIN_TOKEN)) return res.status(401).json({ erro: 'Senha do painel incorreta.' });
  try {
    if (req.method === 'GET') {
      const t = (nome, n = 50) => supabase.from(nome).select('*').order('criado_em', { ascending: false }).limit(n);
      const [destinos, alertas, ofertas, leads, cotacoes] = await Promise.all(
        [t('destinos'), t('alertas_radar'), t('ofertas'), t('leads'), t('cotacoes', 60)]);
      return res.status(200).json({ destinos: ok(destinos).filter(d => d.aprovado), alertas: ok(alertas),
        ofertas: ok(ofertas), leads: ok(leads), cotacoes: ok(cotacoes) });
    }
    const { acao, ...dados } = req.body || {};
    exige(req.method === 'POST' && Object.hasOwn(acoes, acao), 'Ação inválida.');
    return res.status(200).json({ ok: true, resultado: (await acoes[acao](dados)) ?? null });
  } catch (e) {
    console.error(e);
    return res.status(e.status || 500).json({ erro: e.message });
  }
}

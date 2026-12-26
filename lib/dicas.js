// Dicas de venda: regras fixas aplicadas aos preços já guardados (não gasta buscas)
const DIA = 864e5;
const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
// Antecedência em que costuma valer a pena comprar, em dias
const JANELA = { nacional: [21, 60], internacional: [90, 180] };

export async function lerDicas(db, origem = process.env.ORIGEM || 'GIG,SDU', hoje = new Date()) {
  const linhas = ok(await db.from('vitrine').select('*'));
  const vistos = new Map();
  let atualizado = null;
  for (const l of linhas) {
    const [, , de, escopo] = l.chave.split('|');
    // Preço com mais de 2 dias não vira anúncio
    if (de !== origem || !JANELA[escopo] || hoje - new Date(l.atualizado_em) > 2 * DIA) continue;
    for (const d of l.dados) {
      const dias = Math.ceil((new Date(d.ida) - hoje) / DIA);
      if (!(dias > 3) || !(d.preco > 0)) continue;
      const antes = vistos.get(d.nome);
      if (antes && antes.preco <= d.preco) continue;
      const [min, max] = JANELA[escopo];
      vistos.set(d.nome, { nome: d.nome, preco: d.preco, ida: d.ida, volta: d.volta, companhia: d.companhia, escopo,
        momento: dias < min ? 'urgente' : dias <= max ? 'agora' : 'antecipado' });
      if (!atualizado || l.atualizado_em > atualizado) atualizado = l.atualizado_em;
    }
  }
  const ordem = { agora: 0, antecipado: 1, urgente: 2 };
  const melhores = escopo => [...vistos.values()].filter(d => d.escopo === escopo)
    .sort((a, b) => ordem[a.momento] - ordem[b.momento] || a.preco - b.preco);
  // Até 4 nacionais e 2 internacionais
  return { atualizado, itens: [...melhores('nacional').slice(0, 4), ...melhores('internacional').slice(0, 2)] };
}

const reais = v => `R$ ${Math.round(v).toLocaleString('pt-BR')}`;
const br = d => d.split('-').reverse().join('/');
const ROTULO = { agora: 'Anuncie agora', antecipado: 'Vá divulgando', urgente: 'Última hora' };

export function textoAnuncio(d, origem, hoje = new Date()) {
  const bagagem = d.escopo === 'nacional' && /^(gol|latam|azul)$/i.test(d.companhia || '') ? 'Mala de mão inclusa.' : 'Consulte a bagagem incluída.';
  return `✈️ ${origem} → ${d.nome}, ${br(d.ida)} a ${br(d.volta)}\nA partir de ${reais(d.preco)} por pessoa, ida e volta (${d.companhia})\n${bagagem} Preço consultado em ${hoje.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}, sujeito a disponibilidade.\nChama no direct!`;
}

// Resumo do dia: a lista e os 3 primeiros anúncios prontos
export function mensagemDoDia(itens, origem, hoje = new Date()) {
  if (!itens.length) return null;
  const lista = itens.map(d => `• ${d.nome}: ${reais(d.preco)} (${ROTULO[d.momento]})`).join('\n');
  const anuncios = itens.slice(0, 3).map(d => textoAnuncio(d, origem, hoje)).join('\n\n');
  return `🔥 Dicas de venda de hoje, saindo de ${origem}\n${lista}\n\n*Anúncios prontos*\n\n${anuncios}\n\nConfirme o preço no site da companhia antes de postar.`;
}

export async function enviarDicas(db, enviar, hoje = new Date()) {
  const { itens } = await lerDicas(db, undefined, hoje);
  const texto = mensagemDoDia(itens, process.env.ORIGEM_NOME || 'Rio de Janeiro', hoje);
  return texto ? enviar(texto) : false;
}

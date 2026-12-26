import supabase from '../../lib/supabase.js';
import { autorizado } from '../../lib/auth.js';
import { rodarRadar } from '../../lib/radar.js';
import { enviarDicas } from '../../lib/dicas.js';
import { enviarWhatsApp } from '../../lib/whatsapp.js';
import { lerVitrine, mesPadrao } from '../../lib/vitrine.js';

export default async function handler(req, res) {
  if (!autorizado(req, process.env.CRON_SECRET)) return res.status(401).json({ erro: 'Não autorizado' });
  try {
    const resumo = await rodarRadar(supabase);
    for (const [tipo, mes] of [['procurados', mesPadrao()], ['baratos', 0]]) {
      try { await lerVitrine(supabase, tipo, mes, { horas: 12 }); } catch (e) { resumo.erros.push(e.message); }
    }
    try { resumo.whatsapp = await enviarDicas(supabase, enviarWhatsApp); } catch (e) { console.error(e); resumo.erros.push(e.message); }
    return res.status(200).json(resumo);
  }
  catch (e) { console.error(e); return res.status(500).json({ erro: e.message }); }
}

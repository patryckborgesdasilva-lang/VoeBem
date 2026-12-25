import supabase from '../../lib/supabase.js';
import { autorizado } from '../../lib/auth.js';
import { rodarRadar } from '../../lib/radar.js';

export default async function handler(req, res) {
  if (!autorizado(req, process.env.CRON_SECRET)) return res.status(401).json({ erro: 'Não autorizado' });
  try { return res.status(200).json(await rodarRadar(supabase)); }
  catch (e) { console.error(e); return res.status(500).json({ erro: e.message }); }
}

// Envia para o seu próprio número: CallMeBot (grátis, uso pessoal) ou Z-API (pago)
export async function enviarWhatsApp(mensagem) {
  const { CALLMEBOT_APIKEY, ZAPI_INSTANCE, ZAPI_TOKEN, ZAPI_CLIENT_TOKEN, ADMIN_WHATSAPP } = process.env;
  if (!ADMIN_WHATSAPP) return false;
  if (CALLMEBOT_APIKEY) {
    const q = new URLSearchParams({ phone: `55${ADMIN_WHATSAPP.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')}`, text: mensagem, apikey: CALLMEBOT_APIKEY });
    const r = await fetch(`https://api.callmebot.com/whatsapp.php?${q}`, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`CallMeBot: erro ${r.status}`);
    return true;
  }
  if (!ZAPI_INSTANCE || !ZAPI_TOKEN) return false;
  const r = await fetch(`https://api.z-api.io/instances/${ZAPI_INSTANCE}/token/${ZAPI_TOKEN}/send-text`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(ZAPI_CLIENT_TOKEN && { 'Client-Token': ZAPI_CLIENT_TOKEN }) },
    body: JSON.stringify({ phone: `55${ADMIN_WHATSAPP.replace(/\D/g, '')}`, message: mensagem }),
  });
  if (!r.ok) throw new Error(`Z-API: erro ${r.status}`);
  return true;
}

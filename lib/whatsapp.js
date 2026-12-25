export async function enviarWhatsApp(mensagem) {
  const { ZAPI_INSTANCE, ZAPI_TOKEN, ZAPI_CLIENT_TOKEN, ADMIN_WHATSAPP } = process.env;
  if (!ZAPI_INSTANCE || !ZAPI_TOKEN || !ADMIN_WHATSAPP) return false;
  const r = await fetch(`https://api.z-api.io/instances/${ZAPI_INSTANCE}/token/${ZAPI_TOKEN}/send-text`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(ZAPI_CLIENT_TOKEN && { 'Client-Token': ZAPI_CLIENT_TOKEN }) },
    body: JSON.stringify({ phone: `55${ADMIN_WHATSAPP.replace(/\D/g, '')}`, message: mensagem }),
  });
  if (!r.ok) throw new Error(`Z-API: erro ${r.status}`);
  return true;
}

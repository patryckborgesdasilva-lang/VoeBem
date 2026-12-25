import { timingSafeEqual } from 'node:crypto';
// Falha fechada: sem segredo configurado, ninguém entra
export function autorizado(req, segredo) {
  if (!segredo) return false;
  const a = Buffer.from(req.headers.authorization || ''), b = Buffer.from(`Bearer ${segredo}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

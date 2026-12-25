# Radar da agência

## Colocar no ar
1. Supabase: rode `db/schema.sql` no SQL Editor.
2. Vercel: cadastre as variáveis de `.env.example` e publique este repositório.
3. Abra o site, digite o ADMIN_TOKEN e adicione até 3 destinos.
4. Na primeira busca, compare o preço com o Google Flights (2 adultos, ida e volta).

## Como avisa
- Voo: caiu 10% ou mais contra a mediana dos últimos 14 dias (precisa de 10 leituras).
- Pacote: oferta válida + margem <= voo + mediana de hotel (avisa mesmo sem queda do voo).
  A oferta precisa ser do mesmo mês e ter duração parecida (±1 noite). A referência é uma estimativa: confira as datas exatas antes de anunciar.
- Roda todo dia às 6h (Brasília); no plano grátis da Vercel o horário pode variar dentro da hora.

## Ainda não faz
- Ler tarifários direto do e-mail ou de PDF (hoje: cole o texto ou preencha o formulário).
- Publicar posts sozinho.

## Cota
Cada busca de voo ou hotel e cada sugestão de destino gasta a cota da SerpApi. O botão "Buscar agora" também.

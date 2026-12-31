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

## Vitrine e busca (só passagens)
- Busca na tela: 2 consultas SerpApi por clique (1 e 2 pessoas).
- Vitrine (destinos populares e mais baratos): guardada por 24h na tabela `vitrine`; cerca de 2 consultas por dia.
- O radar de queda de preço consulta só voos (sem hotel nem pacotes de operadora).
- Cota grátis da SerpApi: 250 consultas/mês. Com 3 destinos acompanhados, radar (~180) + vitrine (~60) usam quase tudo.

## Dicas no WhatsApp (grátis, CallMeBot)

Na Vercel, crie `ADMIN_WHATSAPP` (DDD + número) e `CALLMEBOT_APIKEY` (chave que o bot responde) e publique de novo. O resumo é enviado todo dia junto com o radar.

## Calendário e comparação de saídas

- Calendário (`google_flights_calendar`): 1 busca por rota e mês. Comparação de saídas: até 8 buscas. Tudo com cache de 24h.
- `aeroportos.json`: aeroportos com voo regular, gerado do OurAirports (domínio público).

## Mapa de voos diretos

Base: github.com/Jonty/airline-route-data (sem licença declarada; uso interno). Mapa: Leaflet (em `vendor/`) com imagens do OpenStreetMap.

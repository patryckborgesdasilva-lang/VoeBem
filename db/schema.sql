-- Rode no SQL Editor do Supabase
create table destinos (id uuid primary key default gen_random_uuid(), cidade text not null, aeroporto text not null,
  mes text not null, noites int not null default 5, aprovado boolean not null default true, criado_em timestamptz not null default now());
create table cotacoes (id uuid primary key default gen_random_uuid(), destino_id uuid references destinos(id),
  data_ida date not null, data_volta date not null, voo numeric not null, companhia text, hotel numeric,
  hotel_novo boolean default false, criado_em timestamptz not null default now());
create table ofertas (id uuid primary key default gen_random_uuid(), operadora text not null, aeroporto text not null,
  data_ida date not null, data_volta date, preco_total numeric not null, validade date not null, regras text,
  criado_em timestamptz not null default now());
create table alertas_radar (id uuid primary key default gen_random_uuid(), chave text not null, tipo text not null,
  destino_id uuid references destinos(id), preco numeric not null, texto text not null, situacao text not null default 'novo',
  criado_em timestamptz not null default now());
create table leads (id uuid primary key default gen_random_uuid(), nome text not null, destino text not null, mes text,
  comprou boolean not null default false, criado_em timestamptz not null default now());
-- Bloqueia acesso público; só o backend (service key) lê e grava
alter table destinos enable row level security;
alter table cotacoes enable row level security;
alter table ofertas enable row level security;
alter table alertas_radar enable row level security;
alter table leads enable row level security;
create table vitrine (chave text primary key, dados jsonb not null, atualizado_em timestamptz not null default now());
alter table vitrine enable row level security;

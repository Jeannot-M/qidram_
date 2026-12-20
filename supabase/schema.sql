-- melostudio : commandes et photos. À exécuter une fois dans le projet Supabase.
-- Seul le serveur du site (clé secrète) y accède : RLS activé sans aucune règle
-- pour les rôles publics, et aucun droit pour anon / authenticated.

create sequence if not exists public.melostudio_order_seq;

create table if not exists public.melostudio_orders (
  id         text primary key check (id ~ '^[a-f0-9]{24}$'),
  number     text not null unique,
  status     text not null,
  created_at timestamptz not null default now(),
  version    integer not null default 0,
  data       jsonb not null
);
create index if not exists melostudio_orders_status_idx on public.melostudio_orders (status);

alter table public.melostudio_orders enable row level security;
revoke all on public.melostudio_orders from anon, authenticated;
revoke all on sequence public.melostudio_order_seq from anon, authenticated;

create or replace function public.melostudio_next_number()
returns bigint
language sql
security invoker
set search_path = ''
as $$ select nextval('public.melostudio_order_seq') $$;
revoke execute on function public.melostudio_next_number() from public, anon, authenticated;
grant execute on function public.melostudio_next_number() to service_role;
grant all on public.melostudio_orders to service_role;
grant usage on sequence public.melostudio_order_seq to service_role;

-- Bucket privé pour les photos (aucune règle d'accès public)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('melostudio-photos', 'melostudio-photos', false, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

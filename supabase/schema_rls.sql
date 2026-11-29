-- =============================================================================
-- Treino Possível — Modelagem Relacional e Políticas de Row Level Security (RLS)
-- =============================================================================

-- Extensão para geração de UUIDs
create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. Tabela de Perfis (1:1 com auth.users)
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  goal text not null default 'Hipertrofia',
  dias_por_semana integer not null default 3 check (dias_por_semana between 1 and 7),
  minutos_por_dia integer not null default 45 check (minutos_por_dia between 10 and 180),
  equipamentos text[] not null default array['Peso corporal']::text[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 2. Tabela de Treinos Realizados / Histórico (1:N com profiles)
-- -----------------------------------------------------------------------------
create table if not exists public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null default 'Treino',
  data_iso text,
  duracao_segundos integer not null default 0,
  series_concluidas integer not null default 0,
  series_totais integer not null default 0,
  status text not null default 'Concluído' check (status in ('Concluído', 'Parcial')),
  exercises jsonb not null default '[]'::jsonb,
  completed_at timestamptz not null default now()
);

create index if not exists idx_workouts_user_completed
  on public.workouts (user_id, completed_at desc);

-- -----------------------------------------------------------------------------
-- 3. Trigger para criar perfil automaticamente ao cadastrar usuário no Auth
-- -----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$ begin insert into public.profiles (id, name, goal) values ( new.id, coalesce(new.raw_user_meta_data ->> 'name', 'Atleta'), 'Hipertrofia' ) on conflict (id) do nothing; return new; end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- -----------------------------------------------------------------------------
-- 4. Row Level Security (RLS)
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.workouts enable row level security;

-- Políticas para public.profiles
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Políticas para public.workouts
drop policy if exists "workouts_select_own" on public.workouts;
create policy "workouts_select_own"
  on public.workouts for select
  using (auth.uid() = user_id);

drop policy if exists "workouts_insert_own" on public.workouts;
create policy "workouts_insert_own"
  on public.workouts for insert
  with check (auth.uid() = user_id);

drop policy if exists "workouts_update_own" on public.workouts;
create policy "workouts_update_own"
  on public.workouts for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "workouts_delete_own" on public.workouts;
create policy "workouts_delete_own"
  on public.workouts for delete
  using (auth.uid() = user_id);
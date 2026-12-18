-- Áreas: el nivel por encima de los proyectos (Clientes, Negocio propio,
-- Personal...). Cada quien crea las suyas; un proyecto pertenece a una sola
-- área o a ninguna.

create table if not exists public.areas (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null check (length(btrim(name)) between 1 and 60),
  color       text not null default '#7c3aed',
  icon        text,
  position    integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  -- Destino de la clave foránea compuesta de projects (abajo).
  unique (id, user_id)
);

create index if not exists areas_user_id_idx on public.areas (user_id, position);

alter table public.areas enable row level security;

drop policy if exists "Users can manage own areas" on public.areas;
create policy "Users can manage own areas"
  on public.areas for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop trigger if exists areas_updated_at on public.areas;
create trigger areas_updated_at
  before update on public.areas
  for each row execute function public.handle_updated_at();

-- ── projects.area_id ──────────────────────────────────────────────────────
-- La comprobación de una clave foránea no pasa por RLS: con una FK simple, un
-- usuario podría colgar su proyecto del área de otro con solo conocer el id.
-- La FK compuesta exige que el área sea del mismo dueño que el proyecto.
-- SET NULL (area_id) suelta solo el área al borrarla; sin la lista de columnas
-- también pondría user_id a null.
alter table public.projects add column if not exists area_id uuid;

alter table public.projects drop constraint if exists projects_area_fkey;
alter table public.projects
  add constraint projects_area_fkey
  foreign key (area_id, user_id) references public.areas (id, user_id)
  on delete set null (area_id);

create index if not exists projects_area_id_idx on public.projects (area_id);

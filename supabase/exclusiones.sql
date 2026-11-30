-- Lista de teléfonos que NUNCA reciben el aviso de WhatsApp (directores, empleados, números de prueba, etc.)
-- Ejecutar en Supabase > SQL Editor. Se puede correr más de una vez.

create table if not exists public.whatsapp_exclusiones (
  telefono text primary key,          -- normalizado, formato 549XXXXXXXXXX (igual que reclamos.telefono_normalizado)
  motivo text,
  creado_por text,
  created_at timestamptz not null default now()
);

alter table public.whatsapp_exclusiones enable row level security;
drop policy if exists "usuarios autenticados" on public.whatsapp_exclusiones;
create policy "usuarios autenticados" on public.whatsapp_exclusiones
  for all to authenticated using (true) with check (true);

-- Actualización en tiempo real del panel.
-- Solo agrega las tablas que todavía no están, así el script se puede correr varias veces sin error.
do $$
declare t text;
begin
  foreach t in array array['whatsapp_exclusiones'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- El panel ya pone whatsapp_eligible = false en los reclamos de estos teléfonos.
-- Como doble seguro, agregar esta condición al WHERE de la vista reclamos_para_notificar
-- (así n8n nunca les manda aunque alguien cargue datos por otro lado):
--
--     and not exists (
--         select 1 from public.whatsapp_exclusiones e
--         where e.telefono = r.telefono_normalizado
--     )

notify pgrst, 'reload schema';

-- Página "Base de datos" del panel: vista con el estado de envío de cada reclamo
-- y permisos para que los usuarios logueados puedan editar y borrar.
-- Requiere chat.sql. Ejecutar en Supabase > SQL Editor. Se puede correr más de una vez.

create or replace view public.reclamos_admin
with (security_invoker = true)  -- respeta los permisos (RLS) de quien consulta
as
select
  r.id, r.numero_reclamo, r.fecha_ingreso, r.estado, r.situacion, r.motivo, r.submotivo,
  r.localidad, r.calle, r.numero_domicilio, r.solicitante,
  r.telefono_original, r.telefono_normalizado, r.telefono_valido, r.whatsapp_eligible, r.updated_at,
  n.total_notifs,
  n.ultimo_estado,
  n.ultima_notif_at,
  n.respuesta,
  n.intentos_error,
  n.ultimo_error,
  coalesce(m.total_mensajes, 0) as total_mensajes,
  case
    when n.total_notifs = 0 then 'no_enviado'
    when n.ultimo_estado ilike '%error%' then 'fallido'
    when n.ultimo_estado ilike 'enviando%' or n.ultimo_estado ilike 'pendiente%' then 'enviando'
    when n.ultimo_estado ilike 'respondi%' or nullif(trim(n.respuesta), '') is not null then 'respondido'
    else 'enviado'
  end as estado_envio
from public.reclamos r
left join lateral (
  select
    count(*) as total_notifs,
    (array_agg(wn.estado order by wn.created_at desc))[1] as ultimo_estado,
    max(coalesce(wn.notificado_at, wn.created_at)) as ultima_notif_at,
    (array_agg(wn.respuesta_usuario order by wn.created_at desc))[1] as respuesta,
    count(*) filter (where wn.estado = 'error') as intentos_error,
    (array_agg(wn.last_notification_error order by wn.created_at desc)
       filter (where wn.last_notification_error is not null and wn.last_notification_error <> 'null'))[1] as ultimo_error
  from public.whatsapp_notificaciones wn
  where wn.reclamo_id = r.id
) n on true
left join lateral (
  select count(*) as total_mensajes from public.whatsapp_mensajes wm where wm.reclamo_id = r.id
) m on true;

grant select on public.reclamos_admin to authenticated;

-- Permisos para editar y borrar desde el panel (solo usuarios logueados).
-- Se agregan a los que ya existan; no quitan ninguno.
drop policy if exists "panel actualiza reclamos" on public.reclamos;
create policy "panel actualiza reclamos" on public.reclamos for update to authenticated using (true) with check (true);
drop policy if exists "panel borra reclamos" on public.reclamos;
create policy "panel borra reclamos" on public.reclamos for delete to authenticated using (true);

drop policy if exists "panel lee notificaciones" on public.whatsapp_notificaciones;
create policy "panel lee notificaciones" on public.whatsapp_notificaciones for select to authenticated using (true);
drop policy if exists "panel borra notificaciones" on public.whatsapp_notificaciones;
create policy "panel borra notificaciones" on public.whatsapp_notificaciones for delete to authenticated using (true);

drop policy if exists "panel borra mensajes" on public.whatsapp_mensajes;
create policy "panel borra mensajes" on public.whatsapp_mensajes for delete to authenticated using (true);

notify pgrst, 'reload schema';

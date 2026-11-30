-- Relevamiento de reclamos NO resueltos (página "Relevamiento" del panel).
-- Requiere chat.sql y admin.sql. Ejecutar en Supabase > SQL Editor. Se puede correr más de una vez.

-- 1) Columnas nuevas en reclamos (la importación no las toca: solo actualiza las columnas del archivo)
alter table public.reclamos add column if not exists relevamiento_detalle text;            -- mensaje del vecino elegido como detalle
alter table public.reclamos add column if not exists relevamiento_mensaje_id uuid;         -- id en whatsapp_mensajes (si el detalle salió de ahí)
alter table public.reclamos add column if not exists relevamiento_detalle_por text;        -- quién eligió el detalle
alter table public.reclamos add column if not exists relevamiento_exportado_at timestamptz; -- última vez que se exportó
alter table public.reclamos add column if not exists relevamiento_exportado_por text;

-- 2) Vista con los reclamos cuya ÚLTIMA notificación quedó como respuesta NO
create or replace view public.relevamiento
with (security_invoker = true)
as
select
  r.id,
  r.numero_reclamo,
  r.solicitante,
  r.telefono_normalizado,
  r.telefono_original,
  r.contacto_verificacion,
  r.motivo,
  r.submotivo,
  r.calle,
  r.numero_domicilio,
  r.localidad,
  r.relevamiento_detalle,
  r.relevamiento_mensaje_id,
  r.relevamiento_detalle_por,
  r.relevamiento_exportado_at,
  r.relevamiento_exportado_por,
  n.estado as notif_estado,
  n.respuesta_usuario,
  coalesce(n.respondido_at, n.updated_at, n.created_at) as respondido_at
from public.reclamos r
join lateral (
  select wn.estado, wn.respuesta_usuario, wn.respondido_at, wn.updated_at, wn.created_at
  from public.whatsapp_notificaciones wn
  where wn.reclamo_id = r.id
  order by wn.created_at desc
  limit 1
) n on true
-- Misma regla que el panel: primero la respuesta del vecino, después el estado
where lower(trim(n.respuesta_usuario)) in ('no', '2')
   or (coalesce(lower(trim(n.respuesta_usuario)), '') not in ('si', 'sí', '1')
       and n.estado ~* 'respondi(do|o)[_ ]?no$');

grant select on public.relevamiento to authenticated;

-- 3) Permisos para el panel (solo usuarios logueados)
-- Cambiar la respuesta SÍ/NO de una notificación
drop policy if exists "panel actualiza notificaciones" on public.whatsapp_notificaciones;
create policy "panel actualiza notificaciones" on public.whatsapp_notificaciones
  for update to authenticated using (true) with check (true);

-- Marcas internas del chat que guarda el panel (no se envían por WhatsApp):
-- 'cierre' = marcado como contestado, 'nota' = cambio de respuesta SÍ/NO
drop policy if exists "panel marca contestado" on public.whatsapp_mensajes;
create policy "panel marca contestado" on public.whatsapp_mensajes for insert to authenticated
  with check (tipo in ('cierre', 'nota') and direccion = 'saliente' and origen = 'operador');

notify pgrst, 'reload schema';

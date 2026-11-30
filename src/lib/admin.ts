/**
 * Página "Base de datos": listado paginado con el estado de envío de cada reclamo,
 * motivos por los que no se envió, errores de Meta y operaciones de edición / borrado.
 */
import { guardarDemo, leerDemo, supabase } from "./api";
import { esElegible, motivoNoElegible, normalizarTelefono } from "./importacion";
import type { Reclamo } from "./types";

export type EstadoEnvio = "no_enviado" | "enviado" | "respondido" | "fallido" | "enviando";

export const ESTADOS_ENVIO: Record<EstadoEnvio, { label: string; clase: string; ayuda: string }> = {
  no_enviado: { label: "No enviado", clase: "bg-slate-100 text-slate-600", ayuda: "Todavía no se le mandó el aviso." },
  enviando: { label: "En envío", clase: "bg-sky-100 text-sky-700", ayuda: "El bot empezó a mandarlo y no terminó. Si quedó así más de un día, se cortó." },
  enviado: { label: "Enviado", clase: "bg-teal-100 text-teal-700", ayuda: "Meta aceptó el aviso; el vecino todavía no respondió." },
  respondido: { label: "Respondido", clase: "bg-emerald-100 text-emerald-700", ayuda: "El vecino contestó." },
  fallido: { label: "Fallido", clase: "bg-rose-100 text-rose-700", ayuda: "Meta rechazó el envío. Se reintenta hasta 3 veces." },
};

/** Fila de la vista reclamos_admin */
export interface FilaAdmin {
  id: string;
  numero_reclamo: string;
  fecha_ingreso: string | null;
  estado: string | null;
  situacion: string | null;
  motivo: string | null;
  submotivo: string | null;
  localidad: string | null;
  calle: string | null;
  numero_domicilio: string | null;
  solicitante: string | null;
  telefono_original: string | null;
  telefono_normalizado: string | null;
  telefono_valido: boolean;
  whatsapp_eligible: boolean;
  updated_at: string | null;
  total_notifs: number;
  ultimo_estado: string | null;
  ultima_notif_at: string | null;
  respuesta: string | null;
  intentos_error: number;
  ultimo_error: string | null;
  total_mensajes: number;
  estado_envio: EstadoEnvio;
}

export type SubfiltroNoEnviado = "todos" | "elegibles" | "no_elegibles";

export interface FiltrosAdmin {
  estado: EstadoEnvio | "todos";
  sub: SubfiltroNoEnviado;
  busqueda: string;
  pagina: number;
}

export const POR_PAGINA = 50;

/* ---------------- Lectura ---------------- */

function filasDemo(): FilaAdmin[] {
  const d = leerDemo();
  return d.reclamos.map((r) => {
    const ns = d.notificaciones.filter((n) => n.reclamo_id === r.id).sort((a, b) => b.created_at.localeCompare(a.created_at));
    const u = ns[0];
    const errores = ns.filter((n) => n.estado === "error");
    const respuesta = u?.respuesta_usuario ?? null;
    let estado_envio: EstadoEnvio = "no_enviado";
    if (u) {
      const e = (u.estado ?? "").toLowerCase();
      estado_envio = e.includes("error") ? "fallido" : e.startsWith("enviando") || e.startsWith("pendiente") ? "enviando" : e.startsWith("respondi") || respuesta ? "respondido" : "enviado";
    }
    return {
      ...r,
      total_notifs: ns.length,
      ultimo_estado: u?.estado ?? null,
      ultima_notif_at: u ? u.notificado_at ?? u.created_at : null,
      respuesta,
      intentos_error: errores.length,
      ultimo_error: errores.find((n) => n.last_notification_error)?.last_notification_error ?? null,
      total_mensajes: d.mensajes.filter((m) => m.reclamo_id === r.id).length,
      estado_envio,
      updated_at: r.updated_at ?? null,
    } as FilaAdmin;
  });
}

function coincide(f: FilaAdmin, filtros: Omit<FiltrosAdmin, "pagina">) {
  if (filtros.estado !== "todos" && f.estado_envio !== filtros.estado) return false;
  if (filtros.estado === "no_enviado" && filtros.sub !== "todos" && f.whatsapp_eligible !== (filtros.sub === "elegibles")) return false;
  const q = filtros.busqueda.trim().toLowerCase();
  return !q || [f.numero_reclamo, f.solicitante, f.telefono_normalizado, f.telefono_original].some((x) => x?.toLowerCase().includes(q));
}

export async function cargarAdmin(filtros: FiltrosAdmin): Promise<{ filas: FilaAdmin[]; total: number; disponible: boolean }> {
  const desde = filtros.pagina * POR_PAGINA;
  if (!supabase) {
    const todas = filasDemo()
      .filter((f) => coincide(f, filtros))
      .sort((a, b) => (b.ultima_notif_at ?? "").localeCompare(a.ultima_notif_at ?? "") || b.numero_reclamo.localeCompare(a.numero_reclamo));
    return { filas: todas.slice(desde, desde + POR_PAGINA), total: todas.length, disponible: true };
  }
  let q = supabase.from("reclamos_admin").select("*", { count: "exact" });
  if (filtros.estado !== "todos") q = q.eq("estado_envio", filtros.estado);
  if (filtros.estado === "no_enviado" && filtros.sub !== "todos") q = q.eq("whatsapp_eligible", filtros.sub === "elegibles");
  const t = filtros.busqueda.trim().replace(/[%,()*]/g, " ").trim();
  if (t) q = q.or(`numero_reclamo.ilike.*${t}*,solicitante.ilike.*${t}*,telefono_normalizado.ilike.*${t.replace(/\D/g, "") || t}*,telefono_original.ilike.*${t}*`);
  q = q
    .order("ultima_notif_at", { ascending: false, nullsFirst: false })
    .order("numero_reclamo", { ascending: false })
    .range(desde, desde + POR_PAGINA - 1);
  const { data, error, count } = await q;
  if (error) {
    if (/reclamos_admin/.test(error.message) && /(does not exist|not find|schema cache)/i.test(error.message)) return { filas: [], total: 0, disponible: false };
    throw error;
  }
  return { filas: (data as FilaAdmin[]).map((f) => ({ ...f, id: String(f.id) })), total: count ?? 0, disponible: true };
}

/** Cantidad de reclamos en cada estado de envío (para las pestañas) */
export async function contarPorEstado(): Promise<Record<EstadoEnvio | "todos", number>> {
  const claves: EstadoEnvio[] = ["no_enviado", "enviando", "enviado", "respondido", "fallido"];
  if (!supabase) {
    const f = filasDemo();
    const r = { todos: f.length } as Record<EstadoEnvio | "todos", number>;
    for (const k of claves) r[k] = f.filter((x) => x.estado_envio === k).length;
    return r;
  }
  const res = await Promise.all([
    supabase.from("reclamos_admin").select("id", { count: "exact", head: true }),
    ...claves.map((k) => supabase!.from("reclamos_admin").select("id", { count: "exact", head: true }).eq("estado_envio", k)),
  ]);
  const r = { todos: res[0].count ?? 0 } as Record<EstadoEnvio | "todos", number>;
  claves.forEach((k, i) => (r[k] = res[i + 1].count ?? 0));
  return r;
}

/* ---------------- Explicaciones ---------------- */

/** Por qué este reclamo no se envió todavía */
export function porQueNoSeEnvio(f: FilaAdmin, exclusiones: Map<string, string>): { texto: string; tono: "info" | "alerta" } {
  const tel = { normalizado: f.telefono_normalizado, valido: f.telefono_valido };
  const razon = motivoNoElegible(f, tel, exclusiones);
  if (razon) return { texto: razon, tono: "alerta" };
  if (!f.whatsapp_eligible) return { texto: "Cumple las reglas pero en la base figura como no elegible. Guardalo de nuevo (Editar) o reimportalo para recalcular.", tono: "alerta" };
  return { texto: "Elegible: se envía en la próxima corrida del bot.", tono: "info" };
}

const CODIGOS_META: Record<string, string> = {
  "131026": "El número no tiene WhatsApp o no puede recibir mensajes.",
  "131047": "Pasaron más de 24 hs: solo se puede mandar una plantilla.",
  "131049": "Meta no lo entregó para no saturar al usuario (límite de mensajes de empresas).",
  "131050": "El vecino pidió no recibir más mensajes de empresas.",
  "131056": "Demasiados mensajes seguidos al mismo número. Reintentar más tarde.",
  "132000": "La cantidad de parámetros no coincide con la plantilla.",
  "132001": "La plantilla no existe o no está aprobada en ese idioma.",
  "132012": "Un parámetro de la plantilla tiene un formato inválido.",
  "131008": "Falta un parámetro obligatorio en el mensaje.",
  "131009": "Algún dato del mensaje es inválido (por ejemplo, el teléfono).",
  "131021": "Se intentó mandar el mensaje al propio número del bot.",
  "130429": "Se superó el límite de mensajes por segundo. Reintentar.",
  "131048": "Meta limitó el envío por calidad del número (muchos bloqueos o reportes).",
  "368": "El número del bot está bloqueado temporalmente por Meta.",
  "190": "El token de WhatsApp venció o es inválido (revisar la credencial en n8n).",
  "100": "Parámetro inválido en la llamada a Meta.",
};

/** Convierte el error guardado por n8n (respuesta de Meta en JSON) en un texto entendible */
export function explicarError(raw: string | null): { texto: string; detalle: string | null } {
  if (!raw) return { texto: "Sin detalle del error.", detalle: null };
  let obj: unknown = raw;
  for (let i = 0; i < 3 && typeof obj === "string"; i++) {
    try {
      obj = JSON.parse(obj);
    } catch {
      break;
    }
  }
  const e = (obj as { error?: { code?: number | string; message?: string; error_data?: { details?: string } } } | null)?.error;
  if (!e) return { texto: typeof obj === "string" ? obj.slice(0, 200) : "Error desconocido.", detalle: typeof raw === "string" ? raw.slice(0, 500) : null };
  const code = e.code != null ? String(e.code) : "";
  const conocido = CODIGOS_META[code];
  const original = [e.message, e.error_data?.details].filter(Boolean).join(" — ");
  return { texto: conocido ? `${conocido}${code ? ` (código ${code})` : ""}` : original || `Error ${code}`, detalle: original || null };
}

/* ---------------- Edición ---------------- */

export const CAMPOS_EDITABLES: { key: keyof Reclamo; label: string }[] = [
  { key: "solicitante", label: "Solicitante" },
  { key: "telefono_original", label: "Teléfono" },
  { key: "estado", label: "Estado" },
  { key: "situacion", label: "Situación" },
  { key: "motivo", label: "Motivo" },
  { key: "submotivo", label: "Submotivo" },
  { key: "calle", label: "Calle" },
  { key: "numero_domicilio", label: "Número" },
  { key: "localidad", label: "Localidad" },
];

export interface CambioCampo {
  campo: string;
  antes: string;
  despues: string;
  calculado?: boolean;
}

const txt = (v: unknown) => (v === null || v === undefined || v === "" ? "(vacío)" : typeof v === "boolean" ? (v ? "Sí" : "No") : String(v));

/** Arma los cambios a guardar (incluye los campos que se recalculan) y la lista para mostrar antes de confirmar */
export function prepararEdicion(f: FilaAdmin, nuevos: Partial<Record<keyof Reclamo, string>>, exclusiones: Map<string, string>) {
  const cambios: Record<string, unknown> = {};
  const lista: CambioCampo[] = [];
  for (const { key, label } of CAMPOS_EDITABLES) {
    if (!(key in nuevos)) continue;
    const nuevo = (nuevos[key] ?? "").trim() || null;
    const viejo = (f[key as keyof FilaAdmin] as string | null) ?? null;
    if ((nuevo ?? "") !== (viejo ?? "")) {
      cambios[key] = nuevo;
      lista.push({ campo: label, antes: txt(viejo), despues: txt(nuevo) });
    }
  }
  // Campos que dependen de otros
  const final = { ...f, ...cambios } as FilaAdmin;
  const tel = "telefono_original" in cambios ? normalizarTelefono(final.telefono_original) : { normalizado: f.telefono_normalizado, valido: f.telefono_valido };
  if ("telefono_original" in cambios) {
    if (tel.normalizado !== f.telefono_normalizado) {
      cambios.telefono_normalizado = tel.normalizado;
      lista.push({ campo: "Teléfono normalizado", antes: txt(f.telefono_normalizado), despues: txt(tel.normalizado), calculado: true });
    }
    if (tel.valido !== f.telefono_valido) {
      cambios.telefono_valido = tel.valido;
      lista.push({ campo: "Teléfono válido", antes: txt(f.telefono_valido), despues: txt(tel.valido), calculado: true });
    }
  }
  const eleg = esElegible(final, tel, exclusiones);
  if (eleg !== f.whatsapp_eligible) {
    cambios.whatsapp_eligible = eleg;
    lista.push({ campo: "Elegible para WhatsApp", antes: txt(f.whatsapp_eligible), despues: txt(eleg), calculado: true });
  }
  return { cambios, lista };
}

export async function guardarEdicion(id: string, cambios: Record<string, unknown>) {
  const datos = { ...cambios, updated_at: new Date().toISOString() };
  if (!supabase) {
    const d = leerDemo();
    const r = d.reclamos.find((x) => x.id === id);
    if (r) Object.assign(r, datos);
    guardarDemo(d);
    return;
  }
  const { data, error } = await supabase.from("reclamos").update(datos).eq("id", id).select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("No se pudo guardar: la base no permitió el cambio. Ejecutá supabase/admin.sql (permisos de edición).");
}

/* ---------------- Borrado y reintentos ---------------- */

/** Borra reclamos con todos sus avisos y mensajes */
export async function borrarReclamos(ids: string[]) {
  if (!ids.length) return;
  if (!supabase) {
    const d = leerDemo();
    const set = new Set(ids);
    d.reclamos = d.reclamos.filter((r) => !set.has(r.id));
    d.notificaciones = d.notificaciones.filter((n) => !set.has(n.reclamo_id));
    d.mensajes = d.mensajes.filter((m) => !set.has(m.reclamo_id));
    guardarDemo(d);
    return;
  }
  for (let i = 0; i < ids.length; i += 100) {
    const parte = ids.slice(i, i + 100);
    const m = await supabase.from("whatsapp_mensajes").delete().in("reclamo_id", parte);
    if (m.error && !/whatsapp_mensajes/.test(m.error.message)) throw m.error;
    const n = await supabase.from("whatsapp_notificaciones").delete().in("reclamo_id", parte);
    if (n.error) throw n.error;
    const r = await supabase.from("reclamos").delete().in("id", parte).select("id");
    if (r.error) throw r.error;
    if ((r.data?.length ?? 0) < parte.length) throw new Error("La base no permitió borrar algunos reclamos. Ejecutá supabase/admin.sql (permisos de borrado).");
  }
}

/**
 * Para que el bot vuelva a intentar: borra los avisos fallidos (y, si se pide, los que quedaron trabados "enviando").
 * La vista reclamos_para_notificar los vuelve a tomar en la próxima corrida.
 */
export async function reintentarEnvio(ids: string[], incluirTrabados: boolean) {
  const estados = incluirTrabados ? ["error", "enviando"] : ["error"];
  if (!supabase) {
    const d = leerDemo();
    const set = new Set(ids);
    d.notificaciones = d.notificaciones.filter((n) => !(set.has(n.reclamo_id) && estados.includes(n.estado ?? "")));
    guardarDemo(d);
    return;
  }
  for (let i = 0; i < ids.length; i += 100) {
    const { error } = await supabase.from("whatsapp_notificaciones").delete().in("reclamo_id", ids.slice(i, i + 100)).in("estado", estados);
    if (error) throw error;
  }
}

import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, ArrowLeftRight, Bot, CheckCircle2, ClipboardList, FileText, Loader2, MapPin, Phone, Pin, Search, SendHorizontal, UserRound, X } from "lucide-react";
import { Avatar, EstadoBadge, Vacio } from "../components/ui";
import Composer from "../components/Composer";
import TextoWhatsApp from "../components/TextoWhatsApp";
import { useDatos } from "../lib/useDatos";
import { useFicha } from "../lib/useFicha";
import { ESTADOS, estadoReclamo, fechaHora, hora, nombreLindo, telefonoLindo, v, type EstadoVisible } from "../lib/format";
import { CHAT_MANUAL_HABILITADO, cambiarRespuesta, elegirDetalle, marcarContestado } from "../lib/api";
import type { EventoChat } from "../lib/hilo";
import { cargarConversaciones, LIMITE_CONVERSACIONES, type FiltroConv } from "../lib/consultas";
import type { Conversacion } from "../lib/types";

type Filtro = FiltroConv | "no_leidas";
const FILTROS: { k: Filtro; label: string }[] = [
  { k: "todas", label: "Todas" },
  { k: "no_leidas", label: "No leídas" },
  { k: "sin_contestar", label: "Sin contestar" },
  { k: "no", label: "Respondió NO" },
  { k: "si", label: "Respondió SÍ" },
  { k: "respondido_otro", label: "Otra respuesta" },
  { k: "pendiente", label: "Esperando" },
];

function diaSeparador(iso: string) {
  const d = new Date(iso);
  if (d.toDateString() === new Date().toDateString()) return "Hoy";
  if (d.toDateString() === new Date(Date.now() - 864e5).toDateString()) return "Ayer";
  return d.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });
}

/** Texto corto del último mensaje para la lista */
function vistaPrevia(c: Conversacion) {
  if (c.ultima_direccion === "saliente" && c.ultimo_contenido === "Marcado como contestado") return "✔ Marcado como contestado";
  const pre = c.ultima_direccion === "saliente" ? (c.ultimo_origen === "bot" ? "🤖 " : "Vos: ") : "";
  return pre + (c.ultimo_contenido ?? "");
}

export default function ConversacionesPage() {
  const { reclamoId } = useParams();
  const navigate = useNavigate();
  const { recientes, conversacionesDisponible, noLeido, verConversacion, versionChat, refrescarChats } = useDatos();
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [q, setQ] = useState("");
  const [qDebounced, setQDebounced] = useState("");
  const [lista, setLista] = useState<Conversacion[] | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [errorLista, setErrorLista] = useState("");
  const finRef = useRef<HTMLDivElement>(null);
  const [marcando, setMarcando] = useState(false);
  const [errorMarca, setErrorMarca] = useState("");

  // Espera a que se termine de escribir antes de buscar en la base
  useEffect(() => {
    const t = setTimeout(() => setQDebounced(q), 350);
    return () => clearTimeout(t);
  }, [q]);

  // Sin filtros se usa la lista que ya está cargada; con filtros o búsqueda se consulta la base (máx. 100)
  const consultaServidor = (filtro !== "todas" && filtro !== "no_leidas") || !!qDebounced.trim();
  useEffect(() => {
    if (!consultaServidor) {
      setLista(null);
      return;
    }
    let vigente = true;
    setBuscando(true);
    cargarConversaciones(filtro as FiltroConv, qDebounced)
      .then((r) => vigente && (setLista(r.lista), setErrorLista("")))
      .catch((e) => vigente && setErrorLista(e instanceof Error ? e.message : String(e)))
      .finally(() => vigente && setBuscando(false));
    return () => {
      vigente = false;
    };
  }, [consultaServidor, filtro, qDebounced, versionChat]);

  const conversaciones = useMemo(() => {
    const base = lista ?? recientes;
    return filtro === "no_leidas" ? base.filter(noLeido) : base;
  }, [lista, recientes, filtro, noLeido]);

  const ficha = useFicha(reclamoId);
  const activo = ficha.reclamo;
  const hilo = ficha.hilo;
  const estActivo: EstadoVisible | null = activo ? estadoReclamo(activo, ficha.ultimaNotif) : null;
  // Relevamiento: mensaje elegido como detalle y cambio de respuesta SÍ/NO
  const [cambiando, setCambiando] = useState<"si" | "no" | null>(null);
  const puedeCambiarRespuesta = !!ficha.ultimaNotif && (estActivo === "si" || estActivo === "no" || estActivo === "respondido_otro");
  const esDetalle = (m: EventoChat) =>
    !!activo?.relevamiento_detalle &&
    (m.mensajeId ? activo.relevamiento_mensaje_id === m.mensajeId : !activo.relevamiento_mensaje_id && activo.relevamiento_detalle === m.contenido);

  async function alternarDetalle(m: EventoChat) {
    if (!reclamoId) return;
    setErrorMarca("");
    try {
      await elegirDetalle(reclamoId, esDetalle(m) ? null : { texto: m.contenido, mensajeId: m.mensajeId ?? null });
      ficha.refrescar();
    } catch (e) {
      setErrorMarca(e instanceof Error ? e.message : String(e));
    }
  }

  // Lo último del chat es del vecino: se puede marcar como contestado sin mandarle nada
  const esperaRespuesta = hilo.length > 0 && hilo[hilo.length - 1].direccion === "entrante";

  async function marcar() {
    if (!reclamoId) return;
    setMarcando(true);
    setErrorMarca("");
    try {
      await marcarContestado(reclamoId);
      verConversacion(reclamoId);
      refrescarChats();
      ficha.refrescar();
    } catch (e) {
      setErrorMarca(e instanceof Error ? e.message : String(e));
    } finally {
      setMarcando(false);
    }
  }

  useEffect(() => {
    finRef.current?.scrollIntoView({ block: "end" });
  }, [reclamoId, hilo.length]);

  // Marca como leído al abrir (o cuando llega algo nuevo mientras está abierto)
  useEffect(() => {
    if (reclamoId && ficha.ultimaEntrada) verConversacion(reclamoId);
  }, [reclamoId, ficha.ultimaEntrada, verConversacion]);

  return (
    <div className="flex h-[calc(100vh-108px)] md:h-screen">
      <section className={`w-full flex-col border-r border-slate-200 bg-white md:flex md:w-80 lg:w-96 ${reclamoId ? "hidden" : "flex"}`}>
        <div className="space-y-3 border-b border-slate-200 p-4">
          <h1 className="text-lg font-semibold text-slate-900">Conversaciones</h1>
          <div className="relative">
            {buscando ? (
              <Loader2 size={15} className="absolute top-1/2 left-2.5 -translate-y-1/2 animate-spin text-slate-400" />
            ) : (
              <Search size={15} className="absolute top-1/2 left-2.5 -translate-y-1/2 text-slate-400" />
            )}
            <input className="input pl-8" placeholder="Buscar solicitante, teléfono o Nro." value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {FILTROS.map((f) => (
              <button
                key={f.k}
                onClick={() => setFiltro(f.k)}
                className={`rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap transition ${filtro === f.k ? "bg-brand-700 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        {!conversacionesDisponible && (
          <div className="m-3 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            <AlertTriangle size={15} className="shrink-0" /> Falta crear la vista de conversaciones: ejecutá <code>supabase/conversaciones.sql</code> en Supabase.
          </div>
        )}
        {errorLista && <div className="m-3 text-xs text-rose-600">{errorLista}</div>}
        <ul className="flex-1 divide-y divide-slate-100 overflow-y-auto">
          {conversaciones.map((c) => {
            const nl = noLeido(c);
            const est: EstadoVisible = c.categoria ?? "otro";
            return (
              <li key={c.reclamo_id}>
                <button
                  onClick={() => navigate(`/conversaciones/${c.reclamo_id}`)}
                  className={`flex w-full gap-3 px-4 py-3 text-left transition hover:bg-slate-50 ${c.reclamo_id === reclamoId ? "bg-brand-50" : ""}`}
                >
                  <Avatar nombre={nombreLindo(c.solicitante)} size={40} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className={`flex-1 truncate text-sm ${nl ? "font-semibold text-slate-900" : "font-medium text-slate-800"}`}>{nombreLindo(c.solicitante)}</span>
                      <span className="shrink-0 text-[11px] text-slate-400">{fechaHora(c.ultima_fecha)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`flex-1 truncate text-xs ${nl ? "text-slate-700" : "text-slate-500"}`}>{vistaPrevia(c)}</span>
                      {nl && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-brand-600" title="No leído" />}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: ESTADOS[est].color }} />
                      <span className="truncate text-[11px] text-slate-400">
                        {c.numero_reclamo} · {c.submotivo ?? "—"}
                      </span>
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
          {!conversaciones.length && <Vacio>{q || filtro !== "todas" ? "No hay conversaciones que coincidan." : "No hay conversaciones."}</Vacio>}
        </ul>
        {conversaciones.length >= LIMITE_CONVERSACIONES && (
          <div className="border-t border-slate-200 px-4 py-2 text-center text-[11px] text-slate-500">
            Se muestran los {LIMITE_CONVERSACIONES} chats más recientes. Usá el buscador o los filtros para encontrar otros.
          </div>
        )}
      </section>

      {reclamoId && !activo ? (
        <section className="grid flex-1 place-items-center bg-slate-100 text-slate-400">
          {ficha.error ? <span className="text-sm text-rose-600">{ficha.error}</span> : <Loader2 className="animate-spin" />}
        </section>
      ) : activo ? (
        <section className="flex min-w-0 flex-1 flex-col bg-slate-100">
          <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3">
            <button className="text-slate-500 md:hidden" onClick={() => navigate("/conversaciones")}>
              <ArrowLeft size={20} />
            </button>
            <Avatar nombre={nombreLindo(activo.solicitante)} />
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold text-slate-900">{nombreLindo(activo.solicitante)}</div>
              <div className="text-xs text-slate-500">
                {telefonoLindo(activo.telefono_normalizado)} · Reclamo {activo.numero_reclamo}
              </div>
            </div>
            {estActivo && <EstadoBadge estado={estActivo} />}
            {puedeCambiarRespuesta && (
              <button
                className="btn border border-slate-200 bg-white py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                onClick={() => setCambiando(estActivo === "si" ? "no" : "si")}
                title="Corregir si el vecino respondió SÍ o NO por error"
              >
                <ArrowLeftRight size={14} /> Cambiar respuesta
              </button>
            )}
            {esperaRespuesta && (
              <button
                className="btn border border-slate-200 bg-white py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                disabled={marcando}
                onClick={marcar}
                title="Lo saca de Sin contestar sin mandarle nada al vecino"
              >
                {marcando ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} className="text-emerald-600" />}
                Marcar como contestado
              </button>
            )}
          </header>
          {errorMarca && <div className="border-b border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">{errorMarca}</div>}

          <div className="flex-1 overflow-y-auto px-4 py-4 md:px-8">
            {hilo.map((m, i) => {
              if (m.tipo === "nota") {
                return (
                  <div key={m.id} className="my-3 flex items-center gap-2 text-[11px] text-amber-700">
                    <span className="h-px flex-1 bg-amber-200" />
                    <ArrowLeftRight size={13} />
                    {m.contenido}
                    {m.enviadoPor ? ` por ${m.enviadoPor}` : ""} · {fechaHora(m.fecha)}
                    <span className="h-px flex-1 bg-amber-200" />
                  </div>
                );
              }
              if (m.tipo === "cierre") {
                return (
                  <div key={m.id} className="my-3 flex items-center gap-2 text-[11px] text-emerald-700">
                    <span className="h-px flex-1 bg-emerald-200" />
                    <CheckCircle2 size={13} />
                    Marcado como contestado{m.enviadoPor ? ` por ${m.enviadoPor}` : ""} · {fechaHora(m.fecha)}
                    <span className="h-px flex-1 bg-emerald-200" />
                  </div>
                );
              }
              const sale = m.direccion === "saliente";
              const nuevoDia = i === 0 || new Date(hilo[i - 1].fecha).toDateString() !== new Date(m.fecha).toDateString();
              const op = sale && m.origen === "operador";
              return (
                <div key={m.id}>
                  {nuevoDia && (
                    <div className="my-3 text-center">
                      <span className="rounded-full bg-white px-3 py-1 text-[11px] font-medium text-slate-500 capitalize shadow-sm">{diaSeparador(m.fecha)}</span>
                    </div>
                  )}
                  <div className={`group mb-2 flex items-center gap-1.5 ${sale ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm shadow-sm md:max-w-[65%] ${!sale && esDetalle(m) ? "ring-2 ring-amber-400 " : ""}${
                        sale ? (op ? "rounded-br-sm bg-brand-700 text-white" : "rounded-br-sm bg-brand-100 text-slate-800") : "rounded-bl-sm bg-white text-slate-800"
                      } ${m.tipo === "notificacion" ? "italic" : ""}`}
                    >
                      {sale && (
                        <div className={`mb-0.5 flex items-center gap-1 text-[10px] font-semibold not-italic uppercase ${op ? "text-brand-100" : "text-brand-700"}`}>
                          {op ? <UserRound size={11} /> : <Bot size={11} />}
                          {op ? m.enviadoPor ?? "Operador" : "Bot"}
                          {m.tipo === "plantilla" && (
                            <span className="ml-1 inline-flex items-center gap-0.5 rounded bg-black/10 px-1 normal-case">
                              <FileText size={10} /> plantilla
                            </span>
                          )}
                        </div>
                      )}
                      <div className="whitespace-pre-wrap">
                        <TextoWhatsApp texto={m.contenido} />
                      </div>
                      <div className={`mt-0.5 text-right text-[10px] not-italic ${op ? "text-brand-100" : "text-slate-400"}`}>{hora(m.fecha)}</div>
                      {!sale && esDetalle(m) && (
                        <div className="mt-1 flex items-center gap-1 border-t border-amber-100 pt-1 text-[10px] font-semibold text-amber-700 uppercase">
                          <Pin size={10} /> Detalle del relevamiento
                        </div>
                      )}
                    </div>
                    {!sale && (estActivo === "no" || esDetalle(m)) && (
                      <button
                        onClick={() => alternarDetalle(m)}
                        className={`shrink-0 rounded-full p-1.5 transition ${esDetalle(m) ? "bg-amber-100 text-amber-700" : "text-slate-400 opacity-0 group-hover:opacity-100 hover:bg-white hover:text-amber-700"}`}
                        title={esDetalle(m) ? "Quitar como detalle" : "Usar este mensaje como detalle del relevamiento"}
                      >
                        {esDetalle(m) ? <X size={14} /> : <Pin size={14} />}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {!hilo.length && <Vacio>Todavía no hay mensajes con este vecino.</Vacio>}
            <div ref={finRef} />
          </div>

          <Composer
            reclamo={activo}
            ultimaEntrada={ficha.ultimaEntrada}
            bloqueo={
              !activo.telefono_valido
                ? "Este reclamo no tiene un teléfono válido para WhatsApp."
                : !ficha.chatDisponible
                  ? "Para escribir desde el panel falta crear la tabla whatsapp_mensajes en Supabase (ver supabase/chat.sql)."
                  : !CHAT_MANUAL_HABILITADO
                    ? "Para escribir desde el panel falta configurar el webhook de n8n (VITE_N8N_WEBHOOK_MENSAJE)."
                    : null
            }
            onEnviado={async () => {
              refrescarChats();
              verConversacion(activo.id);
            }}
          />
        </section>
      ) : (
        <section className="hidden flex-1 place-items-center bg-slate-100 md:grid">
          <div className="text-center text-slate-500">
            <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-full bg-white text-brand-600 shadow-sm">
              <SendHorizontal />
            </div>
            Elegí una conversación para ver los mensajes y responder.
          </div>
        </section>
      )}

      {activo && (
        <aside className="hidden w-72 shrink-0 flex-col gap-4 overflow-y-auto border-l border-slate-200 bg-white p-5 text-sm xl:flex">
          <div className="text-center">
            <div className="flex justify-center">
              <Avatar nombre={nombreLindo(activo.solicitante)} size={56} />
            </div>
            <div className="mt-2 font-semibold text-slate-900">{nombreLindo(activo.solicitante)}</div>
            <div className="font-mono text-xs text-slate-500">{activo.numero_reclamo}</div>
          </div>
          <div className="space-y-2 rounded-lg bg-slate-50 p-3">
            <div className="flex items-center gap-2">
              <Phone size={14} className="shrink-0 text-slate-400" /> {telefonoLindo(activo.telefono_normalizado)}
            </div>
            <div className="flex items-start gap-2">
              <MapPin size={14} className="mt-0.5 shrink-0 text-slate-400" />
              <span>
                {[activo.calle, activo.numero_domicilio].filter(Boolean).join(" ") || "—"}
                {activo.localidad && <span className="text-slate-400"> · {activo.localidad}</span>}
              </span>
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 uppercase">Reclamo</div>
            <div className="mt-1 font-medium">
              {v(activo.motivo)} · {v(activo.submotivo)}
            </div>
            <p className="mt-1 line-clamp-6 text-slate-600">{v(activo.texto_reclamo)}</p>
            <div className="mt-1 text-xs text-slate-400">Ingreso: {fechaHora(activo.fecha_ingreso)}</div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 uppercase">Estado en el sistema</div>
            <div className="mt-1">
              {v(activo.estado)} · {v(activo.situacion)}
            </div>
            {activo.texto_respuesta && <p className="mt-1 line-clamp-4 text-slate-600">{activo.texto_respuesta}</p>}
          </div>
          {(estActivo === "no" || activo.relevamiento_detalle) && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
              <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-amber-800 uppercase">
                <ClipboardList size={13} /> Relevamiento
              </div>
              {activo.relevamiento_detalle ? (
                <p className="text-slate-700">“{activo.relevamiento_detalle}”</p>
              ) : (
                <p className="text-xs text-amber-800">Sin detalle. Pasá el mouse sobre un mensaje del vecino y tocá 📌 para elegirlo.</p>
              )}
              <div className="mt-1 text-[11px] text-slate-500">
                {activo.relevamiento_exportado_at ? `Exportado el ${fechaHora(activo.relevamiento_exportado_at)}` : "Nunca exportado"}
              </div>
            </div>
          )}
        </aside>
      )}
      {cambiando && activo && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4" onClick={() => setCambiando(null)}>
          <div className="card w-full max-w-sm space-y-4 p-5" onClick={(e) => e.stopPropagation()}>
            <h3 className="flex items-center gap-2 font-semibold text-slate-900">
              <ArrowLeftRight size={18} className="text-amber-600" /> Cambiar la respuesta del vecino
            </h3>
            <div className="space-y-2 text-sm text-slate-700">
              <p>
                Reclamo <b>{activo.numero_reclamo}</b> · {nombreLindo(activo.solicitante)}
              </p>
              <div className="flex items-center justify-center gap-3 rounded-lg bg-slate-50 py-3 text-base">
                <span className="rounded-full bg-slate-200 px-3 py-1 font-semibold text-slate-600 line-through">{estActivo ? ESTADOS[estActivo].corto : "—"}</span>
                <ArrowLeftRight size={16} className="text-slate-400" />
                <span className={`rounded-full px-3 py-1 font-semibold ${cambiando === "si" ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}`}>{cambiando === "si" ? "SÍ" : "NO"}</span>
              </div>
              <div className="flex gap-2 text-xs">
                Cambiar a:
                {(["si", "no"] as const).map((x) => (
                  <label key={x} className="flex items-center gap-1">
                    <input type="radio" className="accent-teal-700" checked={cambiando === x} onChange={() => setCambiando(x)} /> {x === "si" ? "SÍ" : "NO"}
                  </label>
                ))}
              </div>
              <p className="text-xs text-slate-500">
                Cambia el resultado en Monitoreo y en el Relevamiento. Al vecino no se le envía nada. En el chat queda registrado quién lo cambió.
              </p>
            </div>
            {errorMarca && <div className="text-sm text-rose-600">{errorMarca}</div>}
            <div className="flex justify-end gap-2">
              <button className="btn-ghost" disabled={marcando} onClick={() => setCambiando(null)}>
                Cancelar
              </button>
              <button
                className="btn-primary"
                disabled={marcando || (estActivo === cambiando)}
                onClick={async () => {
                  setMarcando(true);
                  setErrorMarca("");
                  try {
                    await cambiarRespuesta(activo.id, cambiando, estActivo ? ESTADOS[estActivo].corto : "—");
                    setCambiando(null);
                    refrescarChats();
                    ficha.refrescar();
                  } catch (e) {
                    setErrorMarca(e instanceof Error ? e.message : String(e));
                  } finally {
                    setMarcando(false);
                  }
                }}
              >
                {marcando && <Loader2 size={16} className="animate-spin" />} Confirmar cambio
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, ChevronLeft, ChevronRight, Info, Loader2, MessageCircle, Pencil, RefreshCw, RotateCcw, Search, Trash2, X } from "lucide-react";
import { PageHeader, Vacio } from "../components/ui";
import { useDatos } from "../lib/useDatos";
import { fecha, fechaHora, nombreLindo, telefonoLindo, v } from "../lib/format";
import {
  CAMPOS_EDITABLES,
  ESTADOS_ENVIO,
  POR_PAGINA,
  borrarReclamos,
  cargarAdmin,
  contarPorEstado,
  explicarError,
  guardarEdicion,
  porQueNoSeEnvio,
  prepararEdicion,
  reintentarEnvio,
  type CambioCampo,
  type EstadoEnvio,
  type FilaAdmin,
  type SubfiltroNoEnviado,
} from "../lib/admin";
import type { Reclamo } from "../lib/types";

type Tab = EstadoEnvio | "todos";
const TABS: { id: Tab; label: string }[] = [
  { id: "todos", label: "Todos" },
  { id: "no_enviado", label: "No enviados" },
  { id: "fallido", label: "Fallidos" },
  { id: "enviando", label: "En envío" },
  { id: "enviado", label: "Enviados" },
  { id: "respondido", label: "Respondidos" },
];

type Accion = { tipo: "editar"; fila: FilaAdmin } | { tipo: "borrar"; filas: FilaAdmin[] } | { tipo: "reintentar"; filas: FilaAdmin[] };

export default function BaseDatosPage() {
  const { exclusiones, recargar: recargarTodo } = useDatos();
  const mapaExcl = useMemo(() => new Map(exclusiones.map((e) => [e.telefono, e.motivo ?? ""])), [exclusiones]);

  const [tab, setTab] = useState<Tab>("todos");
  const [sub, setSub] = useState<SubfiltroNoEnviado>("todos");
  const [q, setQ] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [pagina, setPagina] = useState(0);
  const [filas, setFilas] = useState<FilaAdmin[]>([]);
  const [total, setTotal] = useState(0);
  const [conteos, setConteos] = useState<Record<Tab, number> | null>(null);
  const [disponible, setDisponible] = useState(true);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [sel, setSel] = useState<Map<string, FilaAdmin>>(new Map());
  const [accion, setAccion] = useState<Accion | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setBusqueda(q), 350);
    return () => clearTimeout(t);
  }, [q]);

  // Al cambiar de filtro se vuelve a la primera página y se limpia la selección
  useEffect(() => {
    setPagina(0);
    setSel(new Map());
  }, [tab, sub, busqueda]);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const [r, c] = await Promise.all([cargarAdmin({ estado: tab, sub, busqueda, pagina }), contarPorEstado()]);
      setFilas(r.filas);
      setTotal(r.total);
      setDisponible(r.disponible);
      setConteos(c);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setCargando(false);
    }
  }, [tab, sub, busqueda, pagina]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  async function despuesDeCambiar(mensaje: string) {
    setAccion(null);
    setSel(new Map());
    setAviso(mensaje);
    await Promise.all([cargar(), recargarTodo()]);
  }

  const seleccionadas = [...sel.values()];
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const todasMarcadas = filas.length > 0 && filas.every((f) => sel.has(f.id));

  return (
    <>
      <PageHeader
        title="Base de datos"
        subtitle="Revisá el estado de envío de cada reclamo, por qué no se envió, los fallidos, y editá o borrá datos."
        actions={
          <button className="btn-ghost" onClick={cargar}>
            <RefreshCw size={16} className={cargando ? "animate-spin" : ""} /> Actualizar
          </button>
        }
      />
      <div className="space-y-4 p-4 md:p-8">
        {!disponible && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <AlertTriangle size={18} /> Falta crear la vista en Supabase: ejecutá <code>supabase/admin.sql</code>.
          </div>
        )}
        {error && (
          <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <AlertTriangle size={18} /> {error}
          </div>
        )}
        {aviso && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <Info size={18} /> <span className="flex-1">{aviso}</span>
            <button onClick={() => setAviso("")}>
              <X size={16} />
            </button>
          </div>
        )}

        {/* Pestañas por estado de envío */}
        <div className="flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              title={t.id !== "todos" ? ESTADOS_ENVIO[t.id].ayuda : undefined}
              className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${tab === t.id ? "bg-brand-700 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"}`}
            >
              {t.label} <span className="opacity-70">{conteos?.[t.id] ?? "…"}</span>
            </button>
          ))}
        </div>

        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-3">
            <div className="relative">
              <Search size={15} className="absolute top-1/2 left-2.5 -translate-y-1/2 text-slate-400" />
              <input className="input w-72 py-1.5 pl-8" placeholder="Nro. de reclamo, solicitante o teléfono" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            {tab === "no_enviado" && (
              <select className="input w-auto py-1.5" value={sub} onChange={(e) => setSub(e.target.value as SubfiltroNoEnviado)}>
                <option value="todos">Elegibles y no elegibles</option>
                <option value="elegibles">Solo elegibles (esperando al bot)</option>
                <option value="no_elegibles">Solo no elegibles</option>
              </select>
            )}
            {tab !== "todos" && <span className="text-xs text-slate-500">{ESTADOS_ENVIO[tab].ayuda}</span>}

            {seleccionadas.length > 0 && (
              <div className="ml-auto flex items-center gap-2 text-sm">
                <span className="text-slate-500">{seleccionadas.length} seleccionados</span>
                {seleccionadas.some((f) => f.estado_envio === "fallido" || f.estado_envio === "enviando") && (
                  <button className="btn-ghost py-1 text-xs" onClick={() => setAccion({ tipo: "reintentar", filas: seleccionadas.filter((f) => f.estado_envio === "fallido" || f.estado_envio === "enviando") })}>
                    <RotateCcw size={14} /> Reintentar envío
                  </button>
                )}
                <button className="btn-ghost py-1 text-xs text-rose-600" onClick={() => setAccion({ tipo: "borrar", filas: seleccionadas })}>
                  <Trash2 size={14} /> Borrar
                </button>
                <button className="text-xs text-slate-500 hover:underline" onClick={() => setSel(new Map())}>
                  Cancelar
                </button>
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
                <tr>
                  <th className="w-8 px-3 py-2">
                    <input
                      type="checkbox"
                      className="accent-teal-700"
                      checked={todasMarcadas}
                      onChange={(e) => {
                        const m = new Map(sel);
                        for (const f of filas) e.target.checked ? m.set(f.id, f) : m.delete(f.id);
                        setSel(m);
                      }}
                    />
                  </th>
                  <th className="px-3 py-2">Reclamo</th>
                  <th className="px-3 py-2">Solicitante</th>
                  <th className="px-3 py-2">Motivo / Estado</th>
                  <th className="px-3 py-2">Envío</th>
                  <th className="px-3 py-2">Detalle</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filas.map((f) => (
                  <Fila
                    key={f.id}
                    f={f}
                    exclusiones={mapaExcl}
                    marcada={sel.has(f.id)}
                    onMarcar={(b) => {
                      const m = new Map(sel);
                      b ? m.set(f.id, f) : m.delete(f.id);
                      setSel(m);
                    }}
                    onAccion={setAccion}
                  />
                ))}
              </tbody>
            </table>
            {!filas.length && !cargando && <Vacio>No hay reclamos con estos filtros.</Vacio>}
            {!filas.length && cargando && (
              <div className="grid place-items-center p-10 text-slate-400">
                <Loader2 className="animate-spin" />
              </div>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-2 text-sm text-slate-500">
            <span>
              {total ? `${pagina * POR_PAGINA + 1}–${Math.min(total, (pagina + 1) * POR_PAGINA)} de ${total}` : "0 resultados"}
            </span>
            <div className="flex items-center gap-1">
              <button className="btn-ghost px-2 py-1" disabled={pagina === 0 || cargando} onClick={() => setPagina(pagina - 1)}>
                <ChevronLeft size={16} />
              </button>
              <span className="px-2">
                Página {pagina + 1} de {paginas}
              </span>
              <button className="btn-ghost px-2 py-1" disabled={pagina + 1 >= paginas || cargando} onClick={() => setPagina(pagina + 1)}>
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {accion?.tipo === "editar" && <ModalEditar fila={accion.fila} exclusiones={mapaExcl} onCerrar={() => setAccion(null)} onListo={despuesDeCambiar} />}
      {accion?.tipo === "borrar" && <ModalBorrar filas={accion.filas} onCerrar={() => setAccion(null)} onListo={despuesDeCambiar} />}
      {accion?.tipo === "reintentar" && <ModalReintentar filas={accion.filas} onCerrar={() => setAccion(null)} onListo={despuesDeCambiar} />}
    </>
  );
}

/* ---------------- Fila ---------------- */

function Fila({
  f,
  exclusiones,
  marcada,
  onMarcar,
  onAccion,
}: {
  f: FilaAdmin;
  exclusiones: Map<string, string>;
  marcada: boolean;
  onMarcar: (b: boolean) => void;
  onAccion: (a: Accion) => void;
}) {
  const est = ESTADOS_ENVIO[f.estado_envio] ?? ESTADOS_ENVIO.no_enviado;
  let detalle: React.ReactNode = null;
  if (f.estado_envio === "no_enviado") {
    const r = porQueNoSeEnvio(f, exclusiones);
    detalle = <span className={r.tono === "alerta" ? "text-amber-700" : "text-teal-700"}>{r.texto}</span>;
  } else if (f.estado_envio === "fallido") {
    const e = explicarError(f.ultimo_error);
    detalle = (
      <span className="text-rose-700" title={e.detalle ?? undefined}>
        {e.texto}
        <span className="block text-[11px] text-slate-400">
          {f.intentos_error} intento{f.intentos_error === 1 ? "" : "s"} fallido{f.intentos_error === 1 ? "" : "s"}
          {f.intentos_error >= 3 ? " · el bot ya no reintenta" : " · el bot lo reintenta en la próxima corrida"}
        </span>
      </span>
    );
  } else if (f.estado_envio === "enviando") {
    const viejo = f.ultima_notif_at && Date.now() - new Date(f.ultima_notif_at).getTime() > 864e5;
    detalle = <span className={viejo ? "text-amber-700" : "text-slate-500"}>{viejo ? "Trabado desde hace más de un día. Podés reintentar." : "El bot lo está enviando."}</span>;
  } else if (f.estado_envio === "respondido") {
    detalle = <span className="text-slate-600">Respondió: “{f.respuesta ?? "—"}”</span>;
  } else {
    detalle = <span className="text-slate-500">Esperando respuesta del vecino.</span>;
  }

  return (
    <tr className={marcada ? "bg-brand-50/60" : "hover:bg-slate-50"}>
      <td className="px-3 py-2.5">
        <input type="checkbox" className="accent-teal-700" checked={marcada} onChange={(e) => onMarcar(e.target.checked)} />
      </td>
      <td className="px-3 py-2.5 whitespace-nowrap">
        <div className="font-mono text-xs">{f.numero_reclamo}</div>
        <div className="text-[11px] text-slate-400">{fecha(f.fecha_ingreso)}</div>
      </td>
      <td className="px-3 py-2.5">
        <div className="font-medium whitespace-nowrap text-slate-900">{nombreLindo(f.solicitante)}</div>
        <div className={`text-xs ${f.telefono_valido ? "text-slate-500" : "text-rose-600"}`}>{f.telefono_valido ? telefonoLindo(f.telefono_normalizado) : v(f.telefono_original)}</div>
      </td>
      <td className="max-w-56 px-3 py-2.5 text-xs">
        <div className="truncate text-slate-700">{v(f.motivo)}</div>
        <div className="text-slate-400">
          {v(f.estado)} · {v(f.situacion)}
        </div>
      </td>
      <td className="px-3 py-2.5">
        <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${est.clase}`}>{est.label}</span>
        {f.ultima_notif_at && <div className="mt-0.5 text-[11px] text-slate-400">{fechaHora(f.ultima_notif_at)}</div>}
      </td>
      <td className="max-w-80 min-w-56 px-3 py-2.5 text-xs">{detalle}</td>
      <td className="px-3 py-2.5">
        <div className="flex justify-end gap-1">
          {(f.estado_envio === "fallido" || f.estado_envio === "enviando") && (
            <button className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-brand-700" title="Reintentar envío" onClick={() => onAccion({ tipo: "reintentar", filas: [f] })}>
              <RotateCcw size={15} />
            </button>
          )}
          {f.total_notifs + f.total_mensajes > 0 && (
            <Link to={`/conversaciones/${f.id}`} className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-brand-700" title="Ver conversación">
              <MessageCircle size={15} />
            </Link>
          )}
          <button className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-brand-700" title="Editar" onClick={() => onAccion({ tipo: "editar", fila: f })}>
            <Pencil size={15} />
          </button>
          <button className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600" title="Borrar" onClick={() => onAccion({ tipo: "borrar", filas: [f] })}>
            <Trash2 size={15} />
          </button>
        </div>
      </td>
    </tr>
  );
}

/* ---------------- Modales ---------------- */

function Modal({ titulo, children, onCerrar, ancho = "max-w-lg" }: { titulo: React.ReactNode; children: React.ReactNode; onCerrar: () => void; ancho?: string }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4" onClick={onCerrar}>
      <div className={`card max-h-[90vh] w-full overflow-y-auto ${ancho}`} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-3">
          <h3 className="flex-1 font-semibold text-slate-900">{titulo}</h3>
          <button className="text-slate-400 hover:text-slate-700" onClick={onCerrar}>
            <X size={18} />
          </button>
        </div>
        <div className="space-y-4 p-5">{children}</div>
      </div>
    </div>
  );
}

function useEjecutar(onListo: (m: string) => Promise<void>) {
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState("");
  async function ejecutar(fn: () => Promise<void>, mensaje: string) {
    setTrabajando(true);
    setError("");
    try {
      await fn();
      await onListo(mensaje);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setTrabajando(false);
    }
  }
  return { trabajando, error, ejecutar };
}

function ModalEditar({ fila, exclusiones, onCerrar, onListo }: { fila: FilaAdmin; exclusiones: Map<string, string>; onCerrar: () => void; onListo: (m: string) => Promise<void> }) {
  const [valores, setValores] = useState<Partial<Record<keyof Reclamo, string>>>(() =>
    Object.fromEntries(CAMPOS_EDITABLES.map(({ key }) => [key, ((fila as unknown as Record<string, unknown>)[key] as string | null) ?? ""])),
  );
  const [revisando, setRevisando] = useState(false);
  const { trabajando, error, ejecutar } = useEjecutar(onListo);
  const { cambios, lista } = useMemo(() => prepararEdicion(fila, valores, exclusiones), [fila, valores, exclusiones]);

  return (
    <Modal titulo={`Editar reclamo ${fila.numero_reclamo}`} onCerrar={onCerrar}>
      {!revisando ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {CAMPOS_EDITABLES.map(({ key, label }) => (
              <label key={key} className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
                <input className="input py-1.5" value={valores[key] ?? ""} onChange={(e) => setValores({ ...valores, [key]: e.target.value })} />
              </label>
            ))}
          </div>
          <p className="text-xs text-slate-500">El teléfono normalizado y si es elegible para WhatsApp se recalculan solos.</p>
          <div className="flex justify-end gap-2">
            <button className="btn-ghost" onClick={onCerrar}>
              Cancelar
            </button>
            <button className="btn-primary" disabled={!lista.length} onClick={() => setRevisando(true)}>
              Revisar cambios <ArrowRight size={16} />
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-slate-600">Se van a guardar estos cambios en el reclamo <b>{fila.numero_reclamo}</b>:</p>
          <TablaCambios lista={lista} />
          {error && <div className="text-sm text-rose-600">{error}</div>}
          <div className="flex justify-end gap-2">
            <button className="btn-ghost" disabled={trabajando} onClick={() => setRevisando(false)}>
              <ChevronLeft size={16} /> Volver
            </button>
            <button className="btn-primary" disabled={trabajando} onClick={() => ejecutar(() => guardarEdicion(fila.id, cambios), `Reclamo ${fila.numero_reclamo} actualizado.`)}>
              {trabajando && <Loader2 size={16} className="animate-spin" />} Confirmar y guardar
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}

function TablaCambios({ lista }: { lista: CambioCampo[] }) {
  return (
    <table className="w-full text-left text-sm">
      <thead className="text-xs text-slate-500 uppercase">
        <tr>
          <th className="py-1 pr-2">Campo</th>
          <th className="py-1 pr-2">Antes</th>
          <th className="py-1">Después</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {lista.map((c) => (
          <tr key={c.campo}>
            <td className="py-1.5 pr-2 align-top font-medium text-slate-700">
              {c.campo}
              {c.calculado && <span className="block text-[11px] font-normal text-slate-400">se recalcula</span>}
            </td>
            <td className="py-1.5 pr-2 align-top text-rose-700 line-through decoration-rose-300">{c.antes}</td>
            <td className="py-1.5 align-top font-medium text-emerald-700">{c.despues}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ListaReclamos({ filas }: { filas: FilaAdmin[] }) {
  return (
    <ul className="max-h-48 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 text-sm">
      {filas.slice(0, 50).map((f) => (
        <li key={f.id} className="flex gap-2 px-3 py-1.5">
          <span className="font-mono text-xs text-slate-500">{f.numero_reclamo}</span>
          <span className="flex-1 truncate">{nombreLindo(f.solicitante)}</span>
          <span className={`rounded-full px-1.5 text-[11px] ${ESTADOS_ENVIO[f.estado_envio]?.clase}`}>{ESTADOS_ENVIO[f.estado_envio]?.label}</span>
        </li>
      ))}
      {filas.length > 50 && <li className="px-3 py-1.5 text-xs text-slate-500">… y {filas.length - 50} más</li>}
    </ul>
  );
}

function ModalBorrar({ filas, onCerrar, onListo }: { filas: FilaAdmin[]; onCerrar: () => void; onListo: (m: string) => Promise<void> }) {
  const [texto, setTexto] = useState("");
  const { trabajando, error, ejecutar } = useEjecutar(onListo);
  const notifs = filas.reduce((a, f) => a + f.total_notifs, 0);
  const mensajes = filas.reduce((a, f) => a + f.total_mensajes, 0);
  const varios = filas.length > 1;
  const ok = !varios || texto.trim().toUpperCase() === "BORRAR";

  return (
    <Modal
      titulo={
        <span className="flex items-center gap-2">
          <Trash2 size={18} className="text-rose-600" /> Borrar {varios ? `${filas.length} reclamos` : `el reclamo ${filas[0].numero_reclamo}`}
        </span>
      }
      onCerrar={onCerrar}
    >
      <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
        Se van a borrar <b>definitivamente</b>:
        <ul className="mt-1 list-disc pl-5">
          <li>
            {filas.length} reclamo{varios ? "s" : ""}
          </li>
          <li>{notifs} aviso{notifs === 1 ? "" : "s"} de WhatsApp (historial de envíos y respuestas)</li>
          <li>{mensajes} mensaje{mensajes === 1 ? "" : "s"} del chat</li>
        </ul>
        No se puede deshacer. Si el reclamo vuelve a aparecer en un archivo importado, se va a cargar de nuevo como nuevo.
      </div>
      <ListaReclamos filas={filas} />
      {varios && (
        <label className="block text-sm">
          Para confirmar, escribí <b>BORRAR</b>:
          <input className="input mt-1" value={texto} onChange={(e) => setTexto(e.target.value)} autoFocus />
        </label>
      )}
      {error && <div className="text-sm text-rose-600">{error}</div>}
      <div className="flex justify-end gap-2">
        <button className="btn-ghost" disabled={trabajando} onClick={onCerrar}>
          Cancelar
        </button>
        <button
          className="btn bg-rose-600 text-white hover:bg-rose-700"
          disabled={!ok || trabajando}
          onClick={() => ejecutar(() => borrarReclamos(filas.map((f) => f.id)), `${filas.length} reclamo${varios ? "s borrados" : " borrado"}.`)}
        >
          {trabajando && <Loader2 size={16} className="animate-spin" />} Borrar definitivamente
        </button>
      </div>
    </Modal>
  );
}

function ModalReintentar({ filas, onCerrar, onListo }: { filas: FilaAdmin[]; onCerrar: () => void; onListo: (m: string) => Promise<void> }) {
  const { trabajando, error, ejecutar } = useEjecutar(onListo);
  const fallidos = filas.filter((f) => f.estado_envio === "fallido");
  const trabados = filas.filter((f) => f.estado_envio === "enviando");
  const avisos = fallidos.reduce((a, f) => a + f.intentos_error, 0);
  const noElegibles = filas.filter((f) => !f.whatsapp_eligible);

  return (
    <Modal
      titulo={
        <span className="flex items-center gap-2">
          <RotateCcw size={18} className="text-brand-700" /> Reintentar envío
        </span>
      }
      onCerrar={onCerrar}
    >
      <div className="space-y-2 text-sm text-slate-700">
        <p>Para que el bot vuelva a intentar en su próxima corrida, se van a borrar:</p>
        <ul className="list-disc pl-5">
          {fallidos.length > 0 && (
            <li>
              {avisos} aviso{avisos === 1 ? "" : "s"} fallido{avisos === 1 ? "" : "s"} de {fallidos.length} reclamo{fallidos.length === 1 ? "" : "s"} (el contador de intentos vuelve a cero)
            </li>
          )}
          {trabados.length > 0 && (
            <li>
              El aviso trabado "en envío" de {trabados.length} reclamo{trabados.length === 1 ? "" : "s"}
            </li>
          )}
        </ul>
        <p className="text-xs text-slate-500">Los reclamos no se tocan. Se pierde el detalle de los errores anteriores.</p>
      </div>
      {trabados.length > 0 && (
        <div className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          <AlertTriangle size={15} className="shrink-0" />
          Un aviso "en envío" puede haber llegado igual al vecino si el corte fue después de mandarlo. Si lo reintentás, puede recibirlo dos veces.
        </div>
      )}
      {noElegibles.length > 0 && (
        <div className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          <AlertTriangle size={15} className="shrink-0" />
          {noElegibles.length} de estos reclamos hoy no son elegibles: el bot no los va a reintentar hasta corregirlos.
        </div>
      )}
      <ListaReclamos filas={filas} />
      {error && <div className="text-sm text-rose-600">{error}</div>}
      <div className="flex justify-end gap-2">
        <button className="btn-ghost" disabled={trabajando} onClick={onCerrar}>
          Cancelar
        </button>
        <button
          className="btn-primary"
          disabled={trabajando}
          onClick={() => ejecutar(() => reintentarEnvio(filas.map((f) => f.id), trabados.length > 0), "Listo: el bot los va a reintentar en su próxima corrida.")}
        >
          {trabajando && <Loader2 size={16} className="animate-spin" />} Confirmar
        </button>
      </div>
    </Modal>
  );
}

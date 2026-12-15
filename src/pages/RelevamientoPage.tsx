import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Download, FileSpreadsheet, Info, Loader2, MessageCircle, RefreshCw, X } from "lucide-react";
import { PageHeader, Vacio } from "../components/ui";
import { fecha, fechaHora, nombreLindo, telefonoLindo } from "../lib/format";
import { cargarRelevamiento, exportar, type FilaRelevamiento, type FiltrosRelevamiento } from "../lib/relevamiento";
import { marcarExportados } from "../lib/api";
import { useDatos } from "../lib/useDatos";
import { normalizarMotivo } from "../lib/importacion";

export default function RelevamientoPage() {
  const { versionChat } = useDatos();
  const [filtros, setFiltros] = useState<FiltrosRelevamiento>({ soloNuncaExportados: true, soloConDetalle: false, desde: "", hasta: "" });
  const [todas, setTodas] = useState<FilaRelevamiento[]>([]);
  const [disponible, setDisponible] = useState(true);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [exportando, setExportando] = useState<"xlsx" | "csv" | null>(null);
  // Área = motivo del reclamo (se compara sin mayúsculas ni acentos)
  const [area, setArea] = useState("");

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const r = await cargarRelevamiento(filtros);
      setTodas(r.filas);
      setDisponible(r.disponible);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setCargando(false);
    }
  }, [filtros]);

  useEffect(() => {
    cargar();
  }, [cargar, versionChat]);

  const areas = useMemo(() => [...new Set(todas.map((f) => normalizarMotivo(f.motivo)).filter(Boolean))].sort(), [todas]);
  const filas = useMemo(() => (area ? todas.filter((f) => normalizarMotivo(f.motivo) === area) : todas), [todas, area]);
  const sinDetalle = filas.filter((f) => !f.relevamiento_detalle).length;
  const yaExportados = filas.filter((f) => f.relevamiento_exportado_at).length;

  return (
    <>
      <PageHeader
        title="Relevamiento de no resueltos"
        subtitle="Reclamos en los que el vecino respondió que NO se solucionó. Elegí el detalle en cada chat y exportalos."
        actions={
          <button className="btn-ghost" onClick={cargar}>
            <RefreshCw size={16} className={cargando ? "animate-spin" : ""} /> Actualizar
          </button>
        }
      />
      <div className="space-y-4 p-4 md:p-8">
        {!disponible && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <AlertTriangle size={18} /> Falta preparar la base: ejecutá <code>supabase/relevamiento.sql</code> en Supabase.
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

        {/* Filtros */}
        <div className="card flex flex-wrap items-end gap-4 p-4">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 text-sm font-medium">
            <button
              onClick={() => setFiltros({ ...filtros, soloNuncaExportados: true })}
              className={`rounded-md px-3 py-1.5 ${filtros.soloNuncaExportados ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}
            >
              Nunca exportados
            </button>
            <button
              onClick={() => setFiltros({ ...filtros, soloNuncaExportados: false })}
              className={`rounded-md px-3 py-1.5 ${!filtros.soloNuncaExportados ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}
            >
              Todos
            </button>
          </div>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600">Área (motivo)</span>
            <select className="input w-auto py-1.5" value={area} onChange={(e) => setArea(e.target.value)}>
              <option value="">Todas las áreas</option>
              {areas.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600">Respondió NO desde</span>
            <input type="date" className="input py-1.5" value={filtros.desde} onChange={(e) => setFiltros({ ...filtros, desde: e.target.value })} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600">hasta</span>
            <input type="date" className="input py-1.5" value={filtros.hasta} onChange={(e) => setFiltros({ ...filtros, hasta: e.target.value })} />
          </label>
          {(filtros.desde || filtros.hasta) && (
            <button className="text-xs text-slate-500 hover:underline" onClick={() => setFiltros({ ...filtros, desde: "", hasta: "" })}>
              Quitar fechas
            </button>
          )}
          <label className="flex items-center gap-2 pb-2 text-sm text-slate-700">
            <input type="checkbox" className="accent-teal-700" checked={filtros.soloConDetalle} onChange={(e) => setFiltros({ ...filtros, soloConDetalle: e.target.checked })} />
            Solo con detalle elegido
          </label>
          <div className="ml-auto flex gap-2">
            <button className="btn-primary" disabled={!filas.length} onClick={() => setExportando("xlsx")}>
              <FileSpreadsheet size={16} /> Exportar XLSX
            </button>
            <button className="btn-ghost" disabled={!filas.length} onClick={() => setExportando("csv")}>
              <Download size={16} /> CSV
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-4 text-sm text-slate-600">
          <span>
            <b className="text-slate-900">{filas.length}</b> reclamos
          </span>
          <span>
            <b className={sinDetalle ? "text-amber-600" : "text-slate-900"}>{sinDetalle}</b> sin detalle elegido
          </span>
          {!filtros.soloNuncaExportados && (
            <span>
              <b className="text-slate-900">{yaExportados}</b> ya exportados alguna vez
            </span>
          )}
        </div>

        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-2">Vecino</th>
                <th className="px-4 py-2">Reclamo</th>
                <th className="px-4 py-2">Detalle</th>
                <th className="px-4 py-2">Respondió NO</th>
                <th className="px-4 py-2">Exportado</th>
                <th className="px-4 py-2"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filas.map((f) => (
                <tr key={f.id} className="align-top hover:bg-slate-50">
                  <td className="px-4 py-2.5">
                    <div className="font-medium whitespace-nowrap text-slate-900">{nombreLindo(f.solicitante)}</div>
                    <div className="text-xs text-slate-500">{f.telefono_normalizado ? telefonoLindo(f.telefono_normalizado) : f.telefono_original ?? "—"}</div>
                    {f.contacto_verificacion && <div className="text-xs text-slate-400">Contacto: {f.contacto_verificacion}</div>}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="font-mono text-xs whitespace-nowrap">{f.numero_reclamo}</div>
                    <div className="max-w-48 truncate text-xs text-slate-500">{f.submotivo ?? f.motivo ?? ""}</div>
                  </td>
                  <td className="max-w-96 min-w-64 px-4 py-2.5">
                    {f.relevamiento_detalle ? (
                      <span className="whitespace-pre-wrap text-slate-700">“{f.relevamiento_detalle}”</span>
                    ) : (
                      <span className="text-xs text-amber-700">Sin detalle: elegilo en el chat con 📌</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-xs whitespace-nowrap text-slate-500">{fecha(f.respondido_at)}</td>
                  <td className="px-4 py-2.5 text-xs whitespace-nowrap">
                    {f.relevamiento_exportado_at ? <span className="text-slate-500">{fechaHora(f.relevamiento_exportado_at)}</span> : <span className="text-slate-400">Nunca</span>}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <Link to={`/conversaciones/${f.id}`} className="btn-ghost py-1 text-xs" title="Abrir el chat para elegir el detalle">
                      <MessageCircle size={14} /> Chat
                    </Link>
                  </td>
                </tr>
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
      </div>

      {exportando && (
        <ModalExportar
          formato={exportando}
          filas={filas}
          onCerrar={() => setExportando(null)}
          onListo={async (n, marcados) => {
            setExportando(null);
            setAviso(`Se exportaron ${n} reclamos${marcados ? " y quedaron marcados como exportados" : ""}.`);
            await cargar();
          }}
        />
      )}
    </>
  );
}

function ModalExportar({
  formato,
  filas,
  onCerrar,
  onListo,
}: {
  formato: "xlsx" | "csv";
  filas: FilaRelevamiento[];
  onCerrar: () => void;
  onListo: (n: number, marcados: boolean) => Promise<void>;
}) {
  const [marcar, setMarcar] = useState(true);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState("");
  const sinDetalle = filas.filter((f) => !f.relevamiento_detalle).length;
  const repetidos = filas.filter((f) => f.relevamiento_exportado_at).length;

  async function confirmar() {
    setTrabajando(true);
    setError("");
    try {
      exportar(filas, formato);
      if (marcar) await marcarExportados(filas.map((f) => f.id));
      await onListo(filas.length, marcar);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setTrabajando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4" onClick={onCerrar}>
      <div className="card w-full max-w-md space-y-4 p-5" onClick={(e) => e.stopPropagation()}>
        <h3 className="flex items-center gap-2 font-semibold text-slate-900">
          <FileSpreadsheet size={18} className="text-brand-700" /> Exportar {formato.toUpperCase()}
        </h3>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
          <li>
            Se exportan <b>{filas.length}</b> reclamos (los que ves en la lista).
          </li>
          {sinDetalle > 0 && <li className="text-amber-700">{sinDetalle} no tienen detalle elegido: salen con el detalle vacío.</li>}
          {repetidos > 0 && <li>{repetidos} ya se habían exportado antes.</li>}
          <li className="text-slate-500">Columnas: nombre, nro. de reclamo, teléfono, contacto, detalle, motivo, dirección y fecha de respuesta.</li>
        </ul>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="accent-teal-700" checked={marcar} onChange={(e) => setMarcar(e.target.checked)} />
          Marcarlos como exportados (con la fecha de hoy)
        </label>
        {error && <div className="text-sm text-rose-600">{error}</div>}
        <div className="flex justify-end gap-2">
          <button className="btn-ghost" disabled={trabajando} onClick={onCerrar}>
            Cancelar
          </button>
          <button className="btn-primary" disabled={trabajando} onClick={confirmar}>
            {trabajando && <Loader2 size={16} className="animate-spin" />} Descargar
          </button>
        </div>
      </div>
    </div>
  );
}

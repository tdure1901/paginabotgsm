/**
 * Relevamiento de reclamos NO resueltos: los que respondieron NO, con el mensaje elegido como detalle,
 * y su exportación a XLSX / CSV.
 */
import * as XLSX from "xlsx";
import { leerDemo, supabase } from "./api";
import { categoria, fecha, fechaHora, nombreLindo } from "./format";

export interface FilaRelevamiento {
  id: string;
  numero_reclamo: string;
  solicitante: string | null;
  telefono_normalizado: string | null;
  telefono_original: string | null;
  contacto_verificacion: string | null;
  motivo: string | null;
  submotivo: string | null;
  calle: string | null;
  numero_domicilio: string | null;
  localidad: string | null;
  relevamiento_detalle: string | null;
  relevamiento_detalle_por: string | null;
  relevamiento_exportado_at: string | null;
  relevamiento_exportado_por: string | null;
  respondido_at: string;
}

export interface FiltrosRelevamiento {
  soloNuncaExportados: boolean;
  soloConDetalle: boolean;
  /** yyyy-mm-dd (fecha de la respuesta NO), inclusive */
  desde: string;
  hasta: string;
}

const finDelDia = (d: string) => new Date(`${d}T23:59:59.999`).toISOString();
const inicioDelDia = (d: string) => new Date(`${d}T00:00:00`).toISOString();

export async function cargarRelevamiento(f: FiltrosRelevamiento): Promise<{ filas: FilaRelevamiento[]; disponible: boolean }> {
  if (!supabase) {
    const d = leerDemo();
    const filas: FilaRelevamiento[] = [];
    for (const r of d.reclamos) {
      const n = d.notificaciones.filter((x) => x.reclamo_id === r.id).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
      if (!n || categoria(n) !== "no") continue;
      filas.push({ ...r, relevamiento_detalle: r.relevamiento_detalle ?? null, relevamiento_detalle_por: r.relevamiento_detalle_por ?? null, relevamiento_exportado_at: r.relevamiento_exportado_at ?? null, relevamiento_exportado_por: r.relevamiento_exportado_por ?? null, respondido_at: n.respondido_at ?? n.updated_at ?? n.created_at });
    }
    return { filas: filtrar(filas, f).sort((a, b) => b.respondido_at.localeCompare(a.respondido_at)), disponible: true };
  }
  let q = supabase.from("relevamiento").select("*").order("respondido_at", { ascending: false }).limit(5000);
  if (f.soloNuncaExportados) q = q.is("relevamiento_exportado_at", null);
  if (f.soloConDetalle) q = q.not("relevamiento_detalle", "is", null);
  if (f.desde) q = q.gte("respondido_at", inicioDelDia(f.desde));
  if (f.hasta) q = q.lte("respondido_at", finDelDia(f.hasta));
  const { data, error } = await q;
  if (error) {
    if (/relevamiento/.test(error.message) && /(does not exist|not find|schema cache)/i.test(error.message)) return { filas: [], disponible: false };
    throw error;
  }
  return { filas: (data as FilaRelevamiento[]).map((x) => ({ ...x, id: String(x.id) })), disponible: true };
}

function filtrar(filas: FilaRelevamiento[], f: FiltrosRelevamiento) {
  return filas.filter(
    (x) =>
      (!f.soloNuncaExportados || !x.relevamiento_exportado_at) &&
      (!f.soloConDetalle || !!x.relevamiento_detalle) &&
      (!f.desde || x.respondido_at >= inicioDelDia(f.desde)) &&
      (!f.hasta || x.respondido_at <= finDelDia(f.hasta)),
  );
}

/* ---------------- Exportación ---------------- */

const COLUMNAS = [
  "Nombre",
  "Nro. de reclamo",
  "Teléfono",
  "Contacto",
  "Detalle",
  "Motivo",
  "Submotivo",
  "Dirección",
  "Localidad",
  "Fecha de respuesta",
  "Exportado antes",
] as const;

function aFila(x: FilaRelevamiento): Record<(typeof COLUMNAS)[number], string> {
  return {
    Nombre: nombreLindo(x.solicitante),
    "Nro. de reclamo": x.numero_reclamo,
    Teléfono: x.telefono_normalizado ? telefonoLocal(x.telefono_normalizado) : x.telefono_original ?? "",
    Contacto: x.contacto_verificacion ?? "",
    Detalle: x.relevamiento_detalle ?? "",
    Motivo: x.motivo ?? "",
    Submotivo: x.submotivo ?? "",
    Dirección: [x.calle, x.numero_domicilio].filter(Boolean).join(" "),
    Localidad: x.localidad ?? "",
    "Fecha de respuesta": fecha(x.respondido_at),
    "Exportado antes": x.relevamiento_exportado_at ? fechaHora(x.relevamiento_exportado_at) : "",
  };
}

/** 5491134554433 → "11 3455-4433"; 5493414934218 → "341 493-4218" (para llamar desde Argentina) */
function telefonoLocal(t: string) {
  const n = t.replace(/^549/, "");
  if (n.length !== 10) return t;
  return n.startsWith("11") ? `11 ${n.slice(2, 6)}-${n.slice(6)}` : `${n.slice(0, 3)} ${n.slice(3, 6)}-${n.slice(6)}`;
}

function descargar(blob: Blob, nombre: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
}

/** En el CSV, evita que Excel interprete una celda como fórmula (en el XLSX las celdas ya son texto) */
const seguro = (v: string) => (/^[\s\u0000-\u001f]*[=+@-]/.test(v) ? `'${v}` : v);

export function exportar(filas: FilaRelevamiento[], formato: "xlsx" | "csv") {
  const datos = filas.map(aFila);
  const nombre = `relevamiento-no-resueltos-${new Date().toISOString().slice(0, 10)}`;
  if (formato === "csv") {
    const esc = (v: string) => `"${seguro(v).replace(/"/g, '""')}"`;
    const csv = "﻿" + [COLUMNAS.join(";"), ...datos.map((d) => COLUMNAS.map((c) => esc(d[c])).join(";"))].join("\r\n");
    descargar(new Blob([csv], { type: "text/csv;charset=utf-8" }), `${nombre}.csv`);
    return;
  }
  const hoja = XLSX.utils.json_to_sheet(
    datos.map((d) => Object.fromEntries(COLUMNAS.map((c) => [c, d[c]]))),
    { header: [...COLUMNAS] },
  );
  hoja["!cols"] = [24, 16, 20, 22, 60, 22, 24, 26, 18, 16, 18].map((wch) => ({ wch }));
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hoja, "No resueltos");
  const bytes = XLSX.write(libro, { bookType: "xlsx", type: "array" });
  descargar(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${nombre}.xlsx`);
}

import type { Reclamo } from "./types";
import { nombreLindo } from "./format";

/**
 * Plantillas de WhatsApp aprobadas en Meta que se pueden mandar desde el panel.
 * Son las únicas que se pueden enviar cuando pasaron más de 24 hs desde el último mensaje del vecino.
 *
 * Para agregar una: creala y hacé que la aprueben en Meta (WhatsApp Manager → Plantillas),
 * y después sumala acá con el mismo nombre, idioma y cantidad de parámetros ({{1}}, {{2}}, …).
 * `texto` es solo la vista previa que se muestra y se guarda en el chat; tiene que coincidir con la plantilla.
 */
export interface Plantilla {
  nombre: string;
  idioma: string;
  titulo: string;
  parametros: { label: string; valor: (r: Reclamo) => string }[];
  texto: (p: string[]) => string;
}

const direccion = (r: Reclamo) => [r.calle, r.numero_domicilio].filter(Boolean).join(" ") || "Sin especificar";

export const PLANTILLAS: Plantilla[] = [
  {
    nombre: "retomar_conversacion",
    idioma: "es_AR",
    titulo: "Retomar la conversación",
    parametros: [
      { label: "Nombre", valor: (r) => nombreLindo(r.solicitante) },
      { label: "Nro. de reclamo", valor: (r) => r.numero_reclamo },
    ],
    texto: ([nombre, nro]) =>
      `Hola ${nombre} buenos días, por su reclamo de numero: ${nro} le escribimos desde el Área de Espacio Público de la Municipalidad de General San Martín.`,
  },
  {
    nombre: "aviso_reclamo",
    idioma: "es_AR",
    titulo: "Reenviar aviso del reclamo (¿se resolvió?)",
    // Mismos parámetros, en el mismo orden, que manda el workflow Bot Reclamos de n8n
    parametros: [
      { label: "Nombre", valor: (r) => r.solicitante ?? "" },
      { label: "Nro. de reclamo", valor: (r) => r.numero_reclamo },
      { label: "Motivo", valor: (r) => r.motivo || "Sin especificar" },
      { label: "Ubicación", valor: direccion },
    ],
    texto: ([nombre, nro, motivo, ubicacion]) => textoAvisoReclamo(nombre, nro, motivo, ubicacion),
  },
  {
    nombre: "otra_respuesta",
    idioma: "es_AR",
    titulo: "Solo para este reclamo (derivar al CAV)",
    parametros: [],
    texto: () => TEXTO_OTRA_RESPUESTA,
  },
];

/** Texto exacto de la plantilla aviso_reclamo (el encabezado es fijo; el cuerpo lleva 4 variables) */
export function textoAvisoReclamo(nombre: string, nro: string, motivo: string, ubicacion: string) {
  return `Espacio Público – Municipalidad de General San Martín
Hola ${nombre}, ¿cómo estás?
Nos comunicamos desde el equipo de Espacio Público, para informarte que hemos finalizado el abordaje de tu reclamo.

📋 Datos del reclamo
• N.º de reclamo: ${nro}
• Motivo: ${motivo}
• Ubicación: ${ubicacion}

Nos interesa conocer si la intervención realizada solucionó satisfactoriamente el problema informado.
¿Tu reclamo fue solucionado?
Tu respuesta nos ayuda a realizar el seguimiento de los reclamos y mejorar la atención a los vecinos.`;
}

/** Texto de la plantilla otra_respuesta (sin variables). Tiene que ser IGUAL al que se apruebe en Meta. */
export const TEXTO_OTRA_RESPUESTA = `Este es un canal dedicado únicamente a hacer el seguimiento del reclamo indicado en el primer mensaje.
Si tenés dudas sobre otro reclamo o querés hacer un reclamo nuevo, te pedimos que te acerques al Centro de Atención Vecinal (CAV) más cercano a tu domicilio.
Más información en el siguiente link:
https://www.sanmartin.gob.ar/red-de-centros-de-atencion-vecinal`;

/** Ventana de atención de WhatsApp: 24 hs desde el último mensaje del vecino */
export const VENTANA_MS = 24 * 60 * 60 * 1000;

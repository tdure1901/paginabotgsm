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
    nombre: "otro_respuesta",
    idioma: "es_AR",
    titulo: "Solo para este reclamo (derivar al CAV)",
    parametros: [],
    texto: () => TEXTO_OTRA_RESPUESTA,
  },
  {
    nombre: "respuesta_no_resuelto",
    idioma: "es_AR",
    titulo: "Pedir detalle (respondió que NO se solucionó)",
    parametros: [],
    texto: () => `¡Buen día!

Lamentamos que el problema todavía no se haya solucionado. Para poder realizar el seguimiento correspondiente, te pedimos que nos indiques *qué aspectos de tu reclamo siguen sin resolverse*.

Por favor, detallá la situación mediante un mensaje de texto. Recordá que este chatbot no puede recibir ni interpretar audios o videos.

Muchas gracias por avisarnos.`,
  },
  {
    nombre: "solo_mensajes_texto",
    idioma: "es_AR",
    titulo: "Aviso: el chatbot solo recibe texto",
    parametros: [],
    texto: () => `¡Buen día!

Te contamos que este chatbot únicamente puede recibir y procesar mensajes de texto. Por el momento, no es posible visualizar ni interpretar audios, imágenes o videos.

Te pedimos que cualquier información que quieras compartir la envíes por escrito.

Muchas gracias.`,
  },
  {
    nombre: "area_no_corresponde",
    idioma: "es_AR",
    titulo: "Consulta de un área que no es Espacio Público",
    parametros: [],
    texto: () => `¡Buen día!

Te contamos que este chatbot pertenece a la *Secretaría de Espacio Público de la Municipalidad de General San Martín* y está destinado exclusivamente al seguimiento de temas relacionados con las siguientes áreas:

- Higiene Urbana.
- Parques y Paseos.
- Defensa Civil.
- Alumbrado Público.

Por este motivo, este canal no recibe reclamos ni gestiona consultas correspondientes a otras áreas municipales.

¡Muchas gracias por tu comprensión!`,
  },
  {
    nombre: "finalidad_chatbot",
    idioma: "es_AR",
    titulo: "Aclaración: para qué sirve este chatbot",
    parametros: [{ label: "Nro. de reclamo", valor: (r) => r.numero_reclamo }],
    texto: ([nro]) => `¡Buen día!

Te contamos que este canal está destinado exclusivamente al seguimiento y control del reclamo *N.º ${nro}*.

Nuestro objetivo es conocer tu opinión sobre la intervención realizada y saber si el problema fue solucionado satisfactoriamente.

Es importante aclarar que este chatbot no funciona como una vía de recepción de nuevos reclamos o solicitudes, sino como una herramienta para evaluar y hacer seguimiento de las respuestas brindadas por el Área de Espacio Público.

¡Muchas gracias por tu tiempo y colaboración!`,
  },
  {
    nombre: "reclamo_solucionado",
    idioma: "es_AR",
    titulo: "Avisar que el reclamo fue solucionado",
    parametros: [{ label: "Nro. de reclamo", valor: (r) => r.numero_reclamo }],
    texto: ([nro]) => `¡Buen día!

Queremos informarte que desde el Área de Espacio Público se realizó la intervención correspondiente y el problema informado en tu reclamo fue solucionado.

📋 *N.º de reclamo: ${nro}*

Nos alegra poder brindarte una respuesta y seguimos trabajando diariamente para mejorar los espacios públicos y los servicios de nuestra ciudad.

¡Muchas gracias por avisarnos y por tu tiempo!`,
  },
];

/** Texto exacto de la plantilla aviso_reclamo: encabezado fijo, cuerpo con 4 variables y pie (botones aparte) */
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
Tu respuesta nos ayuda a realizar el seguimiento de los reclamos y mejorar la atención a los vecinos.
Este numero es solo un bot. Responder con las opciones.`;
}

/** Texto de la plantilla otro_respuesta (encabezado + cuerpo, sin variables). Tiene que ser IGUAL al aprobado en Meta. */
export const TEXTO_OTRA_RESPUESTA = `Espacio Público – Municipalidad de General San Martín
Este es un canal dedicado únicamente a hacer el seguimiento del reclamo indicado en el primer mensaje.
Si tenés dudas sobre otro reclamo o querés hacer un reclamo nuevo, te pedimos que te acerques al Centro de Atención Vecinal (CAV) más cercano a tu domicilio.
Más información en el siguiente link:
https://www.sanmartin.gob.ar/red-de-centros-de-atencion-vecinal`;

/** Ventana de atención de WhatsApp: 24 hs desde el último mensaje del vecino */
export const VENTANA_MS = 24 * 60 * 60 * 1000;

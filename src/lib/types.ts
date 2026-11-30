/** Fila de la tabla `reclamos` (mismo esquema que la app de Lovable) */
export interface Reclamo {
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
  texto_reclamo: string | null;
  solicitante: string | null;
  telefono_original: string | null;
  telefono_normalizado: string | null;
  telefono_valido: boolean;
  whatsapp_eligible: boolean;
  texto_respuesta: string | null;
  fecha_respuesta: string | null;
  fecha_verificacion: string | null;
  forma_verificacion: string | null;
  observaciones_verificacion: string | null;
  contacto_verificacion: string | null;
  conformidad_verificacion: string | null;
  estado_verificacion: string | null;
  resultado_verificacion: string | null;
  updated_at?: string | null;
}

/** Datos que se importan (sin id) */
export type ReclamoImport = Omit<Reclamo, "id" | "updated_at">;

/** Fila de `whatsapp_notificaciones` (la escribe el flujo de n8n) */
export interface Notificacion {
  id: string;
  created_at: string;
  updated_at: string | null;
  reclamo_id: string;
  estado: string | null;
  respuesta_usuario: string | null;
  notificado_at?: string | null;
  respondido_at?: string | null;
  telefono_destino?: string | null;
  last_notification_error?: string | null;
  notification_attempts?: number | null;
}

/** Fila de `whatsapp_mensajes` (tabla nueva para el chat del CRM) */
export interface MensajeChat {
  id: string;
  created_at: string;
  reclamo_id: string;
  direccion: "saliente" | "entrante";
  origen: "bot" | "operador" | "vecino";
  contenido: string;
  /** "texto" | "plantilla" desde el panel; desde WhatsApp, el tipo de Meta ("text", "button", "reaction", "image"…) */
  tipo?: string | null;
  enviado_por?: string | null;
}

/** Fila de `whatsapp_exclusiones`: teléfonos a los que nunca se les manda el aviso */
export interface Exclusion {
  telefono: string;
  motivo: string | null;
  created_at: string;
  creado_por: string | null;
}

/** Fila de la vista `conversaciones`: un chat con su último mensaje */
export interface Conversacion {
  reclamo_id: string;
  numero_reclamo: string;
  solicitante: string | null;
  telefono_normalizado: string | null;
  motivo: string | null;
  submotivo: string | null;
  ultima_fecha: string;
  ultimo_contenido: string | null;
  ultima_direccion: "saliente" | "entrante";
  ultimo_origen: "bot" | "operador" | "vecino";
  ultima_entrada: string | null;
  notif_estado: string | null;
  notif_respuesta: string | null;
  categoria: "pendiente" | "si" | "no" | "sin_respuesta" | "respondido_otro" | "error" | "otro" | null;
  /** Marcado como finalizado desde el panel (null si nunca se finalizó) */
  finalizado_at?: string | null;
  finalizado_por?: string | null;
  /** true si está finalizado y el vecino no volvió a escribir después */
  finalizado?: boolean;
  /** El último mensaje real (sin contar reacciones) es del vecino y no está finalizado */
  sin_contestar?: boolean;
}

/** Fila de `whatsapp_chats_finalizados` */
export interface ChatFinalizado {
  reclamo_id: string;
  finalizado_at: string;
  finalizado_por: string | null;
}

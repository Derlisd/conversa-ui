/**
 * Lo que una llave de API puede pedir. Los valores son los enums de la API (`api_scope`, `canal_tipo`); la API los vuelve a
 * validar (400), así que esta lista sólo decide qué casillas se ofrecen y qué se descarta del formulario.
 */
export const PERMISOS = [
  { valor: "MENSAJES_ENVIAR", etiqueta: "Enviar mensajes" },
  { valor: "MENSAJES_LEER", etiqueta: "Leer mensajes" },
  { valor: "CONVERSACIONES_LEER", etiqueta: "Leer conversaciones (para el ERP)" },
  { valor: "CANALES_LEER", etiqueta: "Ver los canales" },
  { valor: "WEBHOOKS_ADMIN", etiqueta: "Administrar webhooks" },
  { valor: "ERP_CONECTAR", etiqueta: "Conectar el ERP" },
] as const;

export const TIPOS_DE_CANAL = [
  { valor: "WHATSAPP", etiqueta: "WhatsApp" },
  { valor: "SMS", etiqueta: "SMS" },
  { valor: "EMAIL", etiqueta: "Email" },
  { valor: "WEBHOOK", etiqueta: "Webhook" },
  { valor: "INSTAGRAM", etiqueta: "Instagram" },
  { valor: "MESSENGER", etiqueta: "Messenger" },
] as const;

export const etiquetaDePermiso = (valor: string): string => PERMISOS.find((p) => p.valor === valor)?.etiqueta ?? valor;
export const etiquetaDeTipo = (valor: string): string => TIPOS_DE_CANAL.find((t) => t.valor === valor)?.etiqueta ?? valor;

/** Los filtros de la lista (`?estado=`). Lo que no sea uno de estos vale «activas», que es lo que la API da por defecto. */
export const FILTROS_DE_LLAVES = [
  { valor: "activas", etiqueta: "Activas" },
  { valor: "revocadas", etiqueta: "Revocadas" },
  { valor: "todas", etiqueta: "Todas" },
] as const;

export function estadoDeLlaves(param: string | string[] | undefined): (typeof FILTROS_DE_LLAVES)[number]["valor"] {
  return FILTROS_DE_LLAVES.find((f) => f.valor === param)?.valor ?? "activas";
}

/**
 * Lo que una llave de API puede pedir. Los valores son los enums de la API (`api_scope`, `canal_tipo`); la API los vuelve a
 * validar (400), así que esta lista sólo decide qué casillas se ofrecen y qué se descarta del formulario.
 */
export const PERMISOS = [
  { valor: "MENSAJES_ENVIAR", etiqueta: "Enviar mensajes" },
  { valor: "MENSAJES_LEER", etiqueta: "Leer mensajes" },
  { valor: "CANALES_LEER", etiqueta: "Ver los canales" },
  { valor: "WEBHOOKS_ADMIN", etiqueta: "Administrar webhooks" },
  { valor: "ERP_CONECTAR", etiqueta: "Conectar el ERP" },
] as const;

export const TIPOS_DE_CANAL = [
  { valor: "WHATSAPP", etiqueta: "WhatsApp" },
  { valor: "SMS", etiqueta: "SMS" },
  { valor: "EMAIL", etiqueta: "Email" },
  { valor: "WEBHOOK", etiqueta: "Webhook" },
] as const;

export const etiquetaDePermiso = (valor: string): string => PERMISOS.find((p) => p.valor === valor)?.etiqueta ?? valor;
export const etiquetaDeTipo = (valor: string): string => TIPOS_DE_CANAL.find((t) => t.valor === valor)?.etiqueta ?? valor;

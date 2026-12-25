import { ErrorApi } from "./api";

/** Por qué no se pudo conectar (o renovar) la página de Facebook. Textos propios: nunca se muestra lo que mandó la API. */
const TEXTOS: Record<string, string> = {
  TOKEN_INVALIDO: "Meta dice que ese token no es válido o ya venció. Generá uno nuevo y pegalo completo.",
  TOKEN_OTRA_APP: "Ese token es de otra app de Meta. Generalo para nuestra app.",
  TOKEN_SIN_PERMISOS: "Ese token no tiene todos los permisos sobre la página.",
  PAGINA_NO_ENCONTRADA: "Meta no encuentra esa página con este token. Revisá el id de la página.",
  PAGINA_SIN_ACCESO: "La persona o el usuario de sistema que generó el token no administra esa página. Asignale la página y generá otro token.",
  PAGINA_DE_OTRA_EMPRESA: "Esa página (o su cuenta de Instagram) ya está conectada a otra empresa.",
  PAGINA_EN_EMPRESA_DE_BAJA: "Esa página (o su cuenta de Instagram) figura dada de baja en otra empresa; hay que liberarla primero.",
  PAGINA_EN_USO: "Hay otra operación en curso sobre esa página. Probá de nuevo en un momento.",
  SIN_INSTAGRAM: "La página no tiene una cuenta de Instagram vinculada.",
  INSTAGRAM_CAMBIADO: "La página tiene ahora otra cuenta de Instagram, distinta de la de este canal. Hay que conectar la página de nuevo desde la consola de operador: ahí se reemplaza este canal por el nuevo.",
  CANAL_SIN_PAGINA: "Este canal no tiene su página guardada. Conectalo de nuevo desde la lista de canales.",
  SUSCRIPCION_FALLIDA: "Meta no aceptó avisarnos de los mensajes de la página. Probá de nuevo; si sigue, revisá los permisos del token.",
  META_NO_RESPONDE: "Meta no respondió. Probá de nuevo en un momento.",
  NO_CONFIGURADO: "Falta configurar la app de Meta en el servidor.",
};

const PERMISO = /^[a-z_]{1,60}$/;

/** El texto para la persona, o `null` si el error no es de estos. */
export function errorDePagina(error: unknown): string | null {
  if (!(error instanceof ErrorApi)) return null;
  const { codigo, faltan } = (error.cuerpo ?? {}) as { codigo?: unknown; faltan?: unknown };
  if (typeof codigo !== "string" || !Object.hasOwn(TEXTOS, codigo)) return null;
  // Los nombres de permiso son de Meta: solo se muestran si parecen un permiso.
  const nombres = Array.isArray(faltan) ? faltan.filter((p): p is string => typeof p === "string" && PERMISO.test(p)) : [];
  return nombres.length > 0 ? `${TEXTOS[codigo]} Faltan: ${nombres.join(", ")}.` : TEXTOS[codigo];
}

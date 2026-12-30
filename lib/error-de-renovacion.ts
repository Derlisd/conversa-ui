import { ErrorApi } from "./api";
import { esDeRedes, PERMISOS_WHATSAPP } from "./confirma-al-guardar";
import { errorDePagina } from "./errores-de-pagina";

/** Por qué Meta no aceptó las credenciales nuevas de un canal. La API comprueba antes de guardar: con cualquiera de estos no guardó nada. */
const TEXTOS: Record<string, string> = {
  TOKEN_INVALIDO: "Meta dice que ese identificador de acceso no es válido o ya venció. Generá uno nuevo y pegalo completo.",
  SECRETO_NO_COINCIDE: "El identificador de acceso y la clave secreta no son de la misma app de Meta. Generá el identificador de acceso en la app que ya usa este canal.",
  APP_SIN_SUSCRIPCION: "Ese identificador de acceso es de una app de Meta que no recibe los mensajes de este número: podrías enviar, pero no te llegarían. Generalo en la app que ya usa este canal.",
  TOKEN_SIN_PERMISOS: "El identificador de acceso es válido, pero el usuario del sistema que lo generó no tiene asignadas las dos cuentas de este número en Meta: la de WhatsApp y la de mensajes. Fijate cuál falta: abajo está cada paso.",
  NUMERO_NO_ENCONTRADO: "Ese identificador de acceso no llega al número de este canal. Generalo en la cuenta de Meta que tiene el número.",
  NUMERO_DE_OTRA_WABA: "El número de este canal no está en la cuenta de WhatsApp que tiene registrada.",
  META_NO_RESPONDE: "Meta no respondió y no pudimos comprobar las credenciales. Probá de nuevo en un momento.",
};

/** Los permisos que la API dice que faltan; solo los que conocemos, nunca un texto que venga de afuera. */
function sinPermisos(faltan: unknown): string | null {
  const conocidos = Array.isArray(faltan) ? PERMISOS_WHATSAPP.filter((p) => faltan.includes(p)) : [];
  if (conocidos.length === 0) return null;
  return `A ese identificador de acceso le ${conocidos.length === 1 ? "falta el permiso" : "faltan los permisos"} ${conocidos.join(" y ")}. Generá otro marcando los dos: abajo está cada paso.`;
}

/** El texto para la persona, o `null` si el error no es de esa comprobación. Nunca muestra lo que mandó la API. */
export function errorDeRenovacion(error: unknown, proveedor: string): string | null {
  if (!(error instanceof ErrorApi)) return null;
  if (esDeRedes(proveedor)) {
    const dePagina = errorDePagina(error);
    return dePagina ? `No se guardó nada. ${dePagina}` : null;
  }
  const { codigo, faltan } = (error.cuerpo ?? {}) as { codigo?: unknown; faltan?: unknown };
  const permisos = codigo === "TOKEN_SIN_PERMISOS" ? sinPermisos(faltan) : null;
  if (permisos) return `No se guardó nada. ${permisos}`;
  return typeof codigo === "string" && Object.hasOwn(TEXTOS, codigo) ? `No se guardó nada. ${TEXTOS[codigo]}` : null;
}

/** Qué parte de la guía de Meta abrir con ese error. `cuenta` es el id de la cuenta de WhatsApp que hay que asignar. */
export type GuiaMeta = { paso: "asignar" | "generar"; cuenta?: string };

export function guiaDeRenovacion(error: unknown, proveedor: string): GuiaMeta | undefined {
  if (!(error instanceof ErrorApi) || esDeRedes(proveedor)) return undefined;
  const { codigo, faltan, cuenta } = (error.cuerpo ?? {}) as { codigo?: unknown; faltan?: unknown; cuenta?: unknown };
  if (codigo === "TOKEN_INVALIDO" || (codigo === "TOKEN_SIN_PERMISOS" && sinPermisos(faltan))) return { paso: "generar" };
  if (codigo !== "TOKEN_SIN_PERMISOS") return undefined;
  return { paso: "asignar", ...(typeof cuenta === "string" && /^\d{1,30}$/.test(cuenta) ? { cuenta } : {}) };
}

export type RespuestaRenovar = { avisos?: string[] } | undefined;

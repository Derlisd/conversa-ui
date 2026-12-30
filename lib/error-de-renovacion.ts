import { ErrorApi } from "./api";
import { esDeRedes } from "./confirma-al-guardar";
import { errorDePagina } from "./errores-de-pagina";

/** Por qué Meta no aceptó las credenciales nuevas de un canal. La API comprueba antes de guardar: con cualquiera de estos no guardó nada. */
const TEXTOS: Record<string, string> = {
  TOKEN_INVALIDO: "Meta dice que ese identificador de acceso no es válido o ya venció. Generá uno nuevo y pegalo completo.",
  SECRETO_NO_COINCIDE: "El identificador de acceso y la clave secreta no son de la misma app de Meta. Generá el identificador de acceso en la app que ya usa este canal.",
  APP_SIN_SUSCRIPCION: "Ese identificador de acceso es de una app de Meta que no recibe los mensajes de este número: podrías enviar, pero no te llegarían. Generalo en la app que ya usa este canal.",
  TOKEN_SIN_PERMISOS: "Ese identificador de acceso no tiene permiso sobre la cuenta de WhatsApp de este número. Le hacen falta whatsapp_business_management y whatsapp_business_messaging.",
  NUMERO_NO_ENCONTRADO: "Ese identificador de acceso no llega al número de este canal. Generalo en la cuenta de Meta que tiene el número.",
  NUMERO_DE_OTRA_WABA: "El número de este canal no está en la cuenta de WhatsApp que tiene registrada.",
  META_NO_RESPONDE: "Meta no respondió y no pudimos comprobar las credenciales. Probá de nuevo en un momento.",
};

/** El texto para la persona, o `null` si el error no es de esa comprobación. Nunca muestra lo que mandó la API. */
export function errorDeRenovacion(error: unknown, proveedor: string): string | null {
  if (!(error instanceof ErrorApi)) return null;
  if (esDeRedes(proveedor)) {
    const dePagina = errorDePagina(error);
    return dePagina ? `No se guardó nada. ${dePagina}` : null;
  }
  const { codigo } = (error.cuerpo ?? {}) as { codigo?: unknown };
  return typeof codigo === "string" && Object.hasOwn(TEXTOS, codigo) ? `No se guardó nada. ${TEXTOS[codigo]}` : null;
}

export type RespuestaRenovar = { avisos?: string[] } | undefined;

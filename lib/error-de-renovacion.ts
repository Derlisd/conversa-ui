import { ErrorApi } from "./api";

/** Por qué Meta no aceptó las credenciales nuevas de un canal. La API comprueba antes de guardar: con cualquiera de estos no guardó nada. */
const TEXTOS: Record<string, string> = {
  TOKEN_INVALIDO: "Meta dice que ese access token no es válido o ya venció. Generá uno nuevo y pegalo completo.",
  SECRETO_NO_COINCIDE: "El App secret no es el de la app de Meta que generó ese access token. Completá el App secret de esa app.",
  TOKEN_SIN_PERMISOS: "Ese access token no tiene permiso sobre la cuenta de WhatsApp de este número. Le hacen falta whatsapp_business_management y whatsapp_business_messaging.",
  NUMERO_NO_ENCONTRADO: "Ese access token no llega al número de este canal. Generalo en la cuenta de Meta que tiene el número.",
  NUMERO_DE_OTRA_WABA: "El número de este canal no está en la cuenta de WhatsApp que tiene registrada.",
  META_NO_RESPONDE: "Meta no respondió y no pudimos comprobar las credenciales. Probá de nuevo en un momento.",
};

/** El texto para la persona, o `null` si el error no es de esa comprobación. Nunca muestra lo que mandó la API. */
export function errorDeRenovacion(error: unknown): string | null {
  if (!(error instanceof ErrorApi)) return null;
  const { codigo } = (error.cuerpo ?? {}) as { codigo?: unknown };
  return typeof codigo === "string" && Object.hasOwn(TEXTOS, codigo) ? `No se guardó nada. ${TEXTOS[codigo]}` : null;
}

export type RespuestaRenovar = { avisos?: string[] } | undefined;

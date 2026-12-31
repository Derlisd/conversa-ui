import type { FallaAlta } from "./alta-whatsapp-propia";
import { ErrorApi } from "./api";
import { PERMISOS_WHATSAPP } from "./confirma-al-guardar";

const TEXTOS: Record<string, Omit<FallaAlta, "recargar">> = {
  TOKEN_INVALIDO: { error: "Meta dice que ese identificador de acceso no es válido o ya venció. Copialo de nuevo completo, o generá otro.", paso: "acceso" },
  SECRETO_NO_COINCIDE: { error: "La clave secreta no es de la misma aplicación que el identificador de acceso. Copiá la de la aplicación que elegiste al generarlo.", paso: "clave" },
  TOKEN_SIN_PERMISOS: { error: "El identificador sirve, pero no llega a tu cuenta de WhatsApp. Asignale al usuario del sistema las dos cuentas (WhatsApp y mensajes) y generá otro.", paso: "acceso" },
  SIN_NUMEROS: { error: "Entramos bien a tu cuenta de Meta, pero todavía no tiene ningún número. Agregalo y volvé a buscar.", paso: "numero" },
  CUENTA_REQUERIDA: { error: "Meta no nos dice cuál es tu cuenta de WhatsApp. Pegá su identificador acá abajo y buscamos de nuevo.", pide: "cuenta" },
  NUMERO_NO_ENCONTRADO: { error: "Meta no encuentra ese número con este identificador. Buscá tus números de nuevo.", paso: "numero" },
  NUMERO_DE_OTRA_WABA: { error: "Ese número no está en esa cuenta de WhatsApp. Buscá tus números de nuevo.", paso: "numero" },
  NUMERO_SIN_VERIFICAR: { error: "Falta verificar el número en Meta con el código que llega por SMS o llamada.", paso: "numero" },
  PIN_REQUERIDO: { error: "Para activar este número hace falta un PIN de 6 números.", pide: "pin" },
  PIN_INCORRECTO: { error: "Ese no es el PIN de este número. Es el de la verificación en dos pasos que ya tenía en WhatsApp.", pide: "pin" },
  DEMASIADOS_INTENTOS: { error: "Meta frenó este número por demasiados intentos seguidos. Esperá 72 horas y volvé a probar: insistir ahora no ayuda." },
  NUMERO_RECIEN_BORRADO: { error: "Este número se borró de WhatsApp recién. Esperá 5 minutos y volvé a probar." },
  NUMERO_SIN_REGISTRAR: { error: "Meta no dejó activar el número. Fijate que figure verificado y que ya no esté en la app de WhatsApp del celular, y volvé a probar.", paso: "numero" },
  NUMERO_NO_DISPONIBLE: { error: "Meta todavía no tiene listo este número. Esperá unos minutos y volvé a probar.", paso: "numero" },
  SUSCRIPCION_FALLIDA: { error: "Meta no dejó que tu aplicación reciba los mensajes del número. Revisá que el usuario del sistema tenga acceso total a las dos cuentas y volvé a probar.", paso: "acceso" },
  META_NO_RESPONDE: { error: "Meta no respondió. Probá de nuevo en un momento." },
  NUMERO_DE_OTRA_EMPRESA: { error: "Ese número ya está conectado a otra empresa en Novasis Conecta. Escribinos y lo vemos." },
  NUMERO_YA_CONECTADO: { error: "Ese número ya está conectado y funcionando. Si solo querés cambiar el identificador de acceso, usá «Renovar credenciales» en Canales." },
  CANAL_DE_BAJA: { error: "Ese número lo dimos de baja en tu empresa. Escribinos y lo volvemos a activar." },
  NUMERO_EN_EMPRESA_DE_BAJA: { error: "Ese número figura en una empresa dada de baja. Escribinos y lo liberamos." },
};

/** Texto propio según el código de la API; nunca se muestra lo que mandó Meta. */
export function fallaDeAlta(error: unknown): FallaAlta {
  if (error instanceof ErrorApi) {
    const { codigo, faltan, estado } = (error.cuerpo ?? {}) as { codigo?: unknown; faltan?: unknown; estado?: unknown };
    if (codigo === "NUMERO_NO_DISPONIBLE" && estado === "BANNED") return { error: "Meta bloqueó este número. Podés pedir la revisión en el administrador de WhatsApp, o conectar otro." };
    if (codigo === "NUMERO_NO_DISPONIBLE" && estado !== "PENDING") return { error: "Meta tiene este número fuera de servicio. Mirá qué dice en el administrador de WhatsApp, o conectá otro.", paso: "numero" };
    if (codigo === "TOKEN_SIN_PERMISOS" && Array.isArray(faltan)) {
      const conocidos = PERMISOS_WHATSAPP.filter((p) => faltan.includes(p));
      if (conocidos.length > 0) return { error: `Al identificador le ${conocidos.length === 1 ? "falta el permiso" : "faltan los permisos"} ${conocidos.join(" y ")}. Generá otro marcando los dos.`, paso: "acceso" };
    }
    if (typeof codigo === "string" && Object.hasOwn(TEXTOS, codigo)) return { ...TEXTOS[codigo] };
    if (error.status === 429) return { error: "Hiciste varios intentos seguidos. Esperá un minuto y probá de nuevo." };
    if (error.status === 400) return { error: "Revisá lo que pegaste: algún dato está incompleto." };
  }
  return { error: "No pudimos hablar con Meta ahora. Probá de nuevo en un momento." };
}

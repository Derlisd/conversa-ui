/**
 * Lo que la consola sabe de los canales, compartido por el servidor (las acciones validan) y el
 * navegador (el formulario sólo ofrece combinaciones posibles). Sin imports de servidor.
 *
 * Es una COPIA de dos tablas de la API que ella no publica: `PROVEEDORES_POR_TIPO` en
 * `src/canales/canales.service.ts` y las claves de `Credenciales` en
 * `src/canales/proveedores/canal-provider.interface.ts`. La API sigue siendo la que decide
 * (el DTO de credenciales no valida claves, sólo que sea un objeto), así que si estas tablas se
 * atrasan lo que falla es un proveedor que la API sí acepta y acá no se ofrece, no un dato malo.
 * WEBHOOK no está: no tiene ningún proveedor, así que no existe combinación válida para él.
 */

export const TIPOS = ["WHATSAPP", "SMS", "EMAIL"] as const;
export type Tipo = (typeof TIPOS)[number];

/** Instagram y Messenger no tienen tipo en el formulario manual (se conectan desde la página): acá están para renovarlos. */
export const PROVEEDORES = ["META_CLOUD", "EVOLUTION_CLOUD", "EVOLUTION_BAILEYS", "TWILIO_SMS", "SMTP", "META_INSTAGRAM", "META_MESSENGER"] as const;
export type Proveedor = (typeof PROVEEDORES)[number];

export const PROVEEDORES_POR_TIPO: Record<Tipo, readonly Proveedor[]> = {
  WHATSAPP: ["META_CLOUD", "EVOLUTION_CLOUD", "EVOLUTION_BAILEYS"],
  SMS: ["TWILIO_SMS"],
  EMAIL: ["SMTP"],
};

export const ETIQUETA_TIPO: Record<Tipo, string> = { WHATSAPP: "WhatsApp", SMS: "SMS", EMAIL: "Email" };

export type Campo = {
  /** La clave exacta que lee el proveedor en la API. */
  clave: string;
  etiqueta: string;
  /** Un secreto se escribe como contraseña, nunca se rellena ni vuelve. */
  secreto: boolean;
  ayuda?: string;
  /** Al renovar puede quedar vacío: la API conserva el guardado. */
  conservable?: boolean;
};

/** Todos los campos son obligatorios en el alta; al renovar, los `conservable` pueden quedar vacíos. */
export const CAMPOS: Record<Proveedor, readonly Campo[]> = {
  META_INSTAGRAM: [{ clave: "access_token", etiqueta: "Identificador de acceso (Access token)", secreto: true }],
  META_MESSENGER: [{ clave: "access_token", etiqueta: "Identificador de acceso (Access token)", secreto: true }],
  META_CLOUD: [
    { clave: "access_token", etiqueta: "Identificador de acceso (Access token)", secreto: true },
    { clave: "app_secret", etiqueta: "Clave secreta de la aplicación (App secret)", secreto: true, conservable: true },
  ],
  EVOLUTION_CLOUD: [
    { clave: "base_url", etiqueta: "URL base", secreto: false },
    { clave: "api_key", etiqueta: "API key", secreto: true },
    { clave: "instancia", etiqueta: "Instancia", secreto: false },
  ],
  EVOLUTION_BAILEYS: [
    { clave: "base_url", etiqueta: "URL base", secreto: false },
    { clave: "api_key", etiqueta: "API key", secreto: true },
    { clave: "instancia", etiqueta: "Instancia", secreto: false },
  ],
  TWILIO_SMS: [
    { clave: "account_sid", etiqueta: "Account SID", secreto: false },
    { clave: "auth_token", etiqueta: "Auth token", secreto: true },
    { clave: "from", etiqueta: "Número de origen", secreto: false },
  ],
  SMTP: [
    { clave: "smtp_host", etiqueta: "Servidor", secreto: false },
    { clave: "smtp_port", etiqueta: "Puerto", secreto: false },
    { clave: "smtp_user", etiqueta: "Usuario", secreto: false },
    { clave: "smtp_pass", etiqueta: "Contraseña", secreto: true },
    { clave: "smtp_from", etiqueta: "Remitente", secreto: false },
  ],
};

export function esProveedor(valor: string): valor is Proveedor {
  return (PROVEEDORES as readonly string[]).includes(valor);
}

export function esTipo(valor: string): valor is Tipo {
  return (TIPOS as readonly string[]).includes(valor);
}

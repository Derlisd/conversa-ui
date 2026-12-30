/**
 * Cómo se PRESENTA cada clave de credencial. La API dice CUÁLES son las que pide un canal (`credenciales_requeridas`);
 * esto sólo les pone nombre legible y decide si se escribe como contraseña. Sin imports de servidor: lo usan la acción
 * y el formulario.
 *
 * Una clave que no está acá NO se esconde: se muestra con su nombre tal cual y se escribe como contraseña (lo seguro
 * por defecto). Un campo que no se dibuja sería un callejón sin salida: la API exige una clave que el cliente no puede dar.
 */
const ETIQUETAS: Record<string, string> = {
  access_token: "Identificador de acceso (Access token)",
  app_secret: "Clave secreta de la aplicación (App secret)",
  account_sid: "Account SID",
  auth_token: "Auth token",
  from: "Número de origen",
  api_key: "API key",
  instancia: "Instancia",
  base_url: "URL base",
  smtp_host: "Servidor",
  smtp_port: "Puerto",
  smtp_user: "Usuario",
  smtp_pass: "Contraseña",
  smtp_from: "Remitente",
};

/** Las claves que NO son secretas (se ven al escribirlas). El resto, incluidas las desconocidas, se enmascara. */
const NO_SECRETAS = new Set(["account_sid", "from", "instancia", "base_url", "smtp_host", "smtp_port", "smtp_user", "smtp_from"]);

export const etiquetaDeClave = (clave: string): string => ETIQUETAS[clave] ?? clave;
export const esClaveSecreta = (clave: string): boolean => !NO_SECRETAS.has(clave);

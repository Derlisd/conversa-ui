/** Los que necesita el identificador de acceso de un número de WhatsApp. */
export const PERMISOS_WHATSAPP = ["whatsapp_business_management", "whatsapp_business_messaging"];

/** Instagram y Messenger salen por una página de Facebook: comparten el token. */
export const esDeRedes = (proveedor: string) => proveedor === "META_INSTAGRAM" || proveedor === "META_MESSENGER";

/** ¿La API comprueba las credenciales con el proveedor antes de guardarlas? Hoy, solo las de Meta. */
export const confirmaAlGuardar = (proveedor: string) => proveedor === "META_CLOUD" || esDeRedes(proveedor);

/** Qué pasa al renovar, dicho antes de mandar un canal que la API comprueba con Meta. */
export const textoDeComprobacion = (proveedor: string) =>
  esDeRedes(proveedor)
    ? "Pegá el identificador de acceso nuevo que generaste en Meta. Antes de guardarlo le preguntamos a Meta si sirve para esta página; si no sirve, queda el anterior. Se cambia a la vez en Instagram y Messenger de la página."
    : "Pegá el identificador de acceso nuevo que generaste en Meta. Antes de guardarlo le preguntamos a Meta si sirve para este número; si no sirve, queda el anterior.";

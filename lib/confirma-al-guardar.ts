/** ¿La API comprueba las credenciales con el proveedor antes de guardarlas? Hoy, solo las de Meta. */
export const confirmaAlGuardar = (proveedor: string) => proveedor === "META_CLOUD";

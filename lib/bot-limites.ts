/** Topes de los textos del bot. Viven acá y no en `acciones.ts`: un archivo "use server" sólo puede exportar funciones asíncronas. */
export const MAX_INSTRUCCIONES = 2000;
export const MAX_INFORMACION = 20_000;

/** Pedidos por cliente en 24 h por el chat: la misma regla y el mismo texto que la API. */
export const MIN_PEDIDOS_24H = 1;
export const MAX_PEDIDOS_24H = 20;
export const PEDIDOS_24H_POR_DEFECTO = 3;
export const MENSAJE_TOPE_PEDIDOS = "El tope de pedidos por cliente debe ser un número entero entre 1 y 20.";

/** El número entero entre 1 y 20 que escribió la persona, o `null` si no cumple la regla. */
export function leerTopePedidos(valor: string): number | null {
  const limpio = valor.trim();
  if (!/^\d+$/.test(limpio)) return null;
  const n = Number(limpio);
  return n >= MIN_PEDIDOS_24H && n <= MAX_PEDIDOS_24H ? n : null;
}

/** Fotos de productos por respuesta: la misma regla y el mismo texto que la API. Con 0 el bot no manda fotos. */
export const MIN_FOTOS = 0;
export const MAX_FOTOS = 5;
export const FOTOS_POR_DEFECTO = 5;
export const FOTOS_SUGERIDAS = 3;
export const MENSAJE_MAX_FOTOS = "El máximo de fotos por respuesta debe ser un número entero entre 0 y 5.";

/** El número entero entre 0 y 5 que escribió la persona, o `null` si no cumple la regla. */
export function leerMaxFotos(valor: string): number | null {
  const limpio = valor.trim();
  if (!/^\d+$/.test(limpio)) return null;
  const n = Number(limpio);
  return n >= MIN_FOTOS && n <= MAX_FOTOS ? n : null;
}

export const FACTURAS_DEL_BOT = ["si_pide", "preguntar"] as const;
export const UBICACIONES_DEL_BOT = ["no", "pedir", "obligatoria"] as const;
export const METODOS_ONLINE_DEL_BOT = ["qr", "tarjeta", "billetera"] as const;

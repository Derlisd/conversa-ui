/**
 * Las listas cerradas del bot (días y rubros). Viven aparte de `lib/panel.ts` porque éste importa `server-only` y el formulario
 * del bot es un Client Component: un valor (no un tipo) importado de `panel.ts` rompe el build. `panel.ts` las re-exporta.
 */
export const DIAS_DEL_BOT = ["lun", "mar", "mie", "jue", "vie", "sab", "dom"] as const;
export const RUBROS_DEL_BOT = ["COMERCIO", "GASTRONOMIA", "SERVICIOS", "SALUD", "OTRO"] as const;

import type { DatosClienteDelBot, PagoSugeridoDelBot } from "./panel";

/** Valores por defecto del bot; aparte de `lib/panel.ts` (server-only) porque los usa el formulario, que es de cliente. */
export const DATOS_CLIENTE_POR_DEFECTO: DatosClienteDelBot = { cedula: false, factura: "si_pide", ubicacion: "no" };
export const PAGO_SUGERIDO_POR_DEFECTO: PagoSugeridoDelBot = { medio_id: null, metodo: null };

export const LIBERTADES_DEL_BOT = ["INFORMA", "PROPONE", "HACE"] as const;
/** Cómo se le dice a cada libertad a quien administra el negocio. */
export const NOMBRE_DE_LA_LIBERTAD: Record<(typeof LIBERTADES_DEL_BOT)[number], string> = {
  INFORMA: "Solo informa",
  PROPONE: "Prepara y una persona aprueba",
  HACE: "Lo hace",
};
/** Habilidad que debe estar activa antes que otra (la API lo valida igual). */
export const HABILIDAD_REQUERIDA: Record<string, string> = { cuotas: "condiciones_comerciales", descuento_especial: "condiciones_comerciales" };

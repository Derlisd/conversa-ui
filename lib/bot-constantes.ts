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

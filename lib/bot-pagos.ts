import { unstable_rethrow } from "next/navigation";
import { ErrorApi } from "@/lib/api";
import type { MedioDePagoDeLaTienda } from "@/lib/panel";

export type PagosDeLaTienda = { pagos: MedioDePagoDeLaTienda[] | null; sinErp: string | null; entregas?: string[] };

/**
 * Los medios de pago de la tienda para el formulario del bot, con la lectura que corresponda (la del panel o la de la consola).
 * Sin ERP (409 SIN_ERP) viene el aviso de la API; si no se pueden leer (503, etc.), `pagos: null`. En ambos casos el formulario no envía nada.
 */
export async function leerPagosOpcionales(leer: () => Promise<{ pagos: MedioDePagoDeLaTienda[]; entregas?: string[] }>): Promise<PagosDeLaTienda> {
  try {
    const r = await leer();
    return { pagos: r.pagos, entregas: r.entregas, sinErp: null };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof ErrorApi && error.status === 409) {
      const c = error.cuerpo as { codigo?: unknown; message?: unknown } | null;
      if (c?.codigo === "SIN_ERP" && typeof c.message === "string" && c.message) return { pagos: null, sinErp: c.message };
    }
    return { pagos: null, sinErp: null };
  }
}

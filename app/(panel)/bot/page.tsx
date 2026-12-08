import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/ui";
import { ErrorApi } from "@/lib/api";
import { leerMiBot, leerPagosDelBot, leerPlantillasDelBot, type MedioDePagoDeLaTienda } from "@/lib/panel";
import { FormularioBot } from "./formulario-bot";

export const metadata = { title: "Bot — Novasis Conecta" };

/** Las plantillas son opcionales: si fallan, la pantalla sigue (un 401 o un redirect sí se propagan). */
async function leerPlantillasOpcionales(): Promise<Awaited<ReturnType<typeof leerPlantillasDelBot>>> {
  try {
    return await leerPlantillasDelBot();
  } catch (error) {
    unstable_rethrow(error);
    return {};
  }
}

export type PagosDeLaTienda = { pagos: MedioDePagoDeLaTienda[] | null; sinErp: string | null };

/** Los medios de pago de la tienda: sin ERP (409 SIN_ERP) viene el aviso de la API; si no se pueden leer (503, etc.), `pagos: null`. En ambos casos no se envía nada. */
async function leerPagosOpcionales(): Promise<PagosDeLaTienda> {
  try {
    return { pagos: (await leerPagosDelBot()).pagos, sinErp: null };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof ErrorApi && error.status === 409) {
      const c = error.cuerpo as { codigo?: unknown; message?: unknown } | null;
      if (c?.codigo === "SIN_ERP" && typeof c.message === "string" && c.message) return { pagos: null, sinErp: c.message };
    }
    return { pagos: null, sinErp: null };
  }
}

/** El bot de MI empresa: si responde, de qué rubro, con qué información y herramientas y en qué horario. Una lectura (`GET /panel/bot`). */
export default async function Bot() {
  await connection();
  const [bot, plantillas, pagos] = await Promise.all([leerMiBot(), leerPlantillasOpcionales(), leerPagosOpcionales()]);
  return (
    <>
      <PageHeader eyebrow="Configuración" titulo="Bot" descripcion="Un asistente que responde las consultas de tus clientes y te pasa la conversación cuando hace falta una persona." />
      <FormularioBot bot={bot} plantillas={plantillas} pagos={pagos.pagos} avisoSinErp={pagos.sinErp} />
    </>
  );
}

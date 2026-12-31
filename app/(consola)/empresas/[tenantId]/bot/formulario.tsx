"use client";

import { useCallback } from "react";
import { FormularioBot } from "@/componentes/formulario-bot";
import type { EstadoBot } from "@/lib/bot-cuerpo";
import type { BotDelPanel, MedioDePagoDeLaTienda, PlantillaDelBot, RubroDelBot } from "@/lib/panel";
import { guardarBotDeEmpresa } from "./acciones";

/** El formulario del bot del panel, con la acción de la consola atada a la empresa (una Server Action no se pasa con `bind` desde un Server Component a un Client Component sin envolverla). */
export function FormularioBotDeEmpresa({ tenantId, ...resto }: { tenantId: string; bot: BotDelPanel; plantillas: Partial<Record<RubroDelBot, PlantillaDelBot>>; pagos: MedioDePagoDeLaTienda[] | null; avisoSinErp: string | null; entregas?: string[] }) {
  const guardar = useCallback((previo: EstadoBot, formData: FormData) => guardarBotDeEmpresa(tenantId, previo, formData), [tenantId]);
  return <FormularioBot {...resto} guardar={guardar} />;
}

"use client";

import { entradasDe, useAvisoAlSalir, useVersionEntradas } from "@/lib/bandeja/redactor";
import { SinEnviar } from "./sin-enviar";

/** La bandeja dejó de estar habilitada mientras se escribía: lo que quedó sigue a la vista, para copiarlo. */
export function SinEnviarDeTodas({ yo }: { yo: string }) {
  useVersionEntradas();
  useAvisoAlSalir();
  return entradasDe(yo).map(([id]) => <SinEnviar key={id} llave={`${yo}:${id}`} />);
}

"use client";

import { useState } from "react";
import { usarPersona } from "@/lib/bandeja/persona";
import { entradasDe, useAvisoAlSalir, useVersionEntradas } from "@/lib/bandeja/redactor";
import { SinEnviar } from "./sin-enviar";

/**
 * La bandeja dejó de estar habilitada mientras se escribía: lo que quedó sigue a la vista, para copiarlo. `persona`: la persona y la
 * empresa de la sesión (`personaDe`), así lo escrito en otra empresa se olvida. Se monta con esa `key`.
 */
export function SinEnviarDeTodas({ persona, yo }: { persona: string; yo: string }) {
  useState(() => usarPersona(persona));
  useVersionEntradas();
  useAvisoAlSalir();
  return entradasDe(yo).map(([id]) => <SinEnviar key={id} llave={`${yo}:${id}`} />);
}

"use client";

import { useCallback } from "react";
import { FormularioIntegracionCrm } from "@/componentes/formulario-integracion-crm";
import type { EstadoIntegracionCrm, IntegracionCrm } from "@/lib/integracion-crm";
import { guardarIntegracionCrmDeEmpresa } from "./acciones";

/** El formulario del panel con la acción de la consola atada a la empresa. */
export function FormularioIntegracionDeEmpresa({ tenantId, datos }: { tenantId: string; datos: IntegracionCrm }) {
  const guardar = useCallback((previo: EstadoIntegracionCrm, formData: FormData) => guardarIntegracionCrmDeEmpresa(tenantId, previo, formData), [tenantId]);
  return <FormularioIntegracionCrm datos={datos} guardar={guardar} />;
}

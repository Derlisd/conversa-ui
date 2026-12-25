"use client";

import { useActionState } from "react";
import { BotonEnviar, Nota } from "@/components/ui";
import type { PlantillaAviso } from "@/lib/operador";
import { crearPlantillasAviso, type EstadoPlantillasAviso } from "./acciones";

/** Con qué palabras se muestra cada fila; una plantilla que Meta clasificó fuera de UTILITY no se usa. */
function textoDeEstado(p: PlantillaAviso): string {
  if (p.estado !== "FALTA" && p.estado !== "ERROR_ALTA" && p.categoria && p.categoria !== "UTILITY") {
    return "Meta la marcó como marketing: no se usa";
  }
  const motivo = p.motivo ? `: ${p.motivo}` : "";
  switch (p.estado) {
    case "APROBADA":
      return "Aprobada";
    case "PENDIENTE":
      return "En revisión en Meta";
    case "RECHAZADA":
      return `Rechazada${motivo}`;
    case "PAUSADA":
      return "Pausada";
    case "DESACTIVADA":
      return "Desactivada";
    case "ERROR_ALTA":
      return `No se pudo crear${motivo}`;
    default:
      return "Falta crear";
  }
}

/** Las plantillas que Meta debe aprobar para avisar fuera de las 24 h: estado por fila y un botón para crear o reintentar. */
export function PlantillasAviso({ tenantId, canalId, iniciales }: { tenantId: string; canalId: string; iniciales: PlantillaAviso[] | null }) {
  const [estado, accion, pendiente] = useActionState<EstadoPlantillasAviso, FormData>(crearPlantillasAviso, {});
  const plantillas = estado.plantillas ?? iniciales;

  if (!plantillas) {
    return <Nota tono="warn">No pudimos leer el estado de las plantillas.</Nota>;
  }
  const faltan = plantillas.some((p) => p.estado === "FALTA");
  const fallidas = plantillas.some((p) => p.estado === "RECHAZADA" || p.estado === "ERROR_ALTA");
  const boton = fallidas ? "Reintentar" : faltan ? "Crear plantillas" : null;

  return (
    <div className="flex flex-col gap-2">
      <h3 className="font-mono text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase">Plantillas de avisos</h3>
      {estado.error ? <Nota tono="bad">{estado.error}</Nota> : null}
      <ul aria-label="Plantillas de avisos" className="m-0 grid list-none gap-1 p-0 text-sm text-ink">
        {plantillas.map((p) => (
          <li key={p.clave}>
            <span className="font-mono text-[12.5px]">{p.nombre}</span>: {textoDeEstado(p)}
          </li>
        ))}
      </ul>
      {boton ? (
        <form action={accion} className="self-start">
          <input type="hidden" name="tenant_id" value={tenantId} />
          <input type="hidden" name="canal_id" value={canalId} />
          <BotonEnviar variant="outline" size="sm" disabled={pendiente}>
            {pendiente ? "Creando…" : boton}
          </BotonEnviar>
        </form>
      ) : null}
    </div>
  );
}

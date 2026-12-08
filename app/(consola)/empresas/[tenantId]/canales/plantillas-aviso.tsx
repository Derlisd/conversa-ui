"use client";

import { useActionState } from "react";
import type { PlantillaAviso } from "@/lib/operador";
import { crearPlantillasAviso, type EstadoPlantillasAviso } from "./acciones";
import estilos from "../../empresas.module.css";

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
    return <p className={estilos.ayuda}>No pudimos leer el estado de las plantillas.</p>;
  }
  const faltan = plantillas.some((p) => p.estado === "FALTA");
  const fallidas = plantillas.some((p) => p.estado === "RECHAZADA" || p.estado === "ERROR_ALTA");
  const boton = fallidas ? "Reintentar" : faltan ? "Crear plantillas" : null;

  return (
    <div>
      <h3>Plantillas de avisos</h3>
      {estado.error ? (
        <p role="alert" className={estilos.aviso}>
          {estado.error}
        </p>
      ) : null}
      <ul aria-label="Plantillas de avisos">
        {plantillas.map((p) => (
          <li key={p.clave}>
            <span>{p.nombre}</span>: {textoDeEstado(p)}
          </li>
        ))}
      </ul>
      {boton ? (
        <form action={accion}>
          <input type="hidden" name="tenant_id" value={tenantId} />
          <input type="hidden" name="canal_id" value={canalId} />
          <button type="submit" disabled={pendiente} className={estilos.secundario}>
            {pendiente ? "Creando…" : boton}
          </button>
        </form>
      ) : null}
    </div>
  );
}

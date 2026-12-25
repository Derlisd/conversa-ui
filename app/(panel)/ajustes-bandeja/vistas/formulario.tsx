"use client";

import { useState } from "react";
import { filtrosDe, pestaniaDe } from "@/app/bandeja/_componentes/vistas";
import { FiltrosActivos, PanelFiltros, useNombres } from "@/app/bandeja/_componentes/filtros";
import { PESTANIAS } from "@/app/bandeja/_componentes/navegacion-bandeja";
import { Campo, Input } from "@/components/ui";
import type { Equipo, FiltrosBandeja, OrdenLista, Pestania, Vista } from "@/lib/bandeja/tipos";
import { escribirUrl, leerUrl } from "@/lib/bandeja/url";
import type { EstadoAccion } from "@/lib/formulario";
import { Seleccion } from "../../ruteo/campos";
import { Formulario } from "../lista";
import { crearVistaAction, editarVistaAction } from "./acciones";

export const ORDENES: Record<OrdenLista, string> = { prioridad: "Prioridad", antiguas: "Más antiguas esperando", recientes: "Más recientes" };

/** Lo guardado que dejó de valer se descarta, como hace la API al usar la vista: si no, no se podría volver a guardar. */
const vigentes = (filtros: FiltrosBandeja): FiltrosBandeja =>
  leerUrl(new URL(escribirUrl({ pestania: "todas", vista: null, orden: "prioridad", filtros, conversacion: null }), "http://x").searchParams).filtros;

/** Los filtros se arman con las mismas piezas de la bandeja, para que signifiquen lo mismo. */
export function FormularioVista({ vista, equipos, alTerminar, alCancelar }: { vista?: Vista; equipos: Equipo[]; alTerminar(r: EstadoAccion): void; alCancelar(): void }) {
  const [nombre, setNombre] = useState(vista?.nombre ?? "");
  const [equipo, setEquipo] = useState(vista?.equipo_id ?? "");
  const [orden, setOrden] = useState<OrdenLista>(vista?.orden_lista ?? "prioridad");
  const [pestania, setPestania] = useState<Pestania>(vista ? pestaniaDe(vista) : "todas");
  const [filtros, setFiltros] = useState<FiltrosBandeja>(() => vigentes(filtrosDe(vista)));
  const nombres = useNombres(filtros);
  // Las cerradas no tienen prioridad: la API la rechaza al listar.
  const ordenFinal: OrdenLista = pestania === "cerradas" && orden === "prioridad" ? "recientes" : orden;
  const limpiar = () => setFiltros(filtros.q ? { q: filtros.q } : {});

  const datos = () => {
    const { q, ...resto } = filtros;
    const texto = q?.trim();
    return { nombre: nombre.trim(), filtros: { ...resto, ...(texto && { q: texto }), pestania }, orden_lista: ordenFinal, equipo_id: equipo || null };
  };

  return (
    <Formulario
      validar={() => (nombre.trim() ? null : "Escribí el nombre de la vista.")}
      guardar={(persona) => (vista ? editarVistaAction(persona, vista.id, datos()) : crearVistaAction(persona, datos()))}
      alTerminar={alTerminar}
      alCancelar={alCancelar}
      textoGuardar={vista ? "Guardar" : "Crear vista"}
    >
      <Campo etiqueta="Nombre" requerido>
        <Input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={60} autoComplete="off" />
      </Campo>
      <Campo etiqueta="La ven">
        <Seleccion value={equipo} onChange={(e) => setEquipo(e.target.value)}>
          <option value="">Todos</option>
          {equipos.map((e) => (
            <option key={e.id} value={e.id}>
              {e.nombre}
            </option>
          ))}
          {equipo && !equipos.some((e) => e.id === equipo) && <option value={equipo}>Equipo inactivo</option>}
        </Seleccion>
      </Campo>
      <Campo etiqueta="Se abre en">
        <Seleccion value={pestania} onChange={(e) => setPestania(e.target.value as Pestania)}>
          {Object.entries(PESTANIAS).map(([valor, p]) => (
            <option key={valor} value={valor}>
              {p.nombre}
            </option>
          ))}
        </Seleccion>
      </Campo>
      <Campo etiqueta="Orden">
        <Seleccion value={ordenFinal} onChange={(e) => setOrden(e.target.value as OrdenLista)}>
          {Object.entries(ORDENES).map(([valor, texto]) => (
            <option key={valor} value={valor} disabled={pestania === "cerradas" && valor === "prioridad"}>
              {texto}
            </option>
          ))}
        </Seleccion>
      </Campo>
      <Campo etiqueta="Que contenga el texto">
        <Input value={filtros.q ?? ""} onChange={(e) => setFiltros({ ...filtros, q: e.target.value || undefined })} maxLength={100} autoComplete="off" />
      </Campo>
      <fieldset className="min-w-0 rounded-lg border border-line">
        <legend className="ms-2 px-1 text-sm font-medium text-ink">Filtros</legend>
        <FiltrosActivos filtros={filtros} nombres={nombres} onCambio={setFiltros} onSoltarVista={() => undefined} onLimpiar={limpiar} />
        <div className="flex items-center justify-between gap-2 px-3 py-1.5">
          <span className="text-xs text-muted-foreground">Más filtros: estado, persona, equipo, canal, etiquetas y fechas.</span>
          <PanelFiltros filtros={filtros} nombres={nombres} onCambio={setFiltros} onLimpiar={limpiar} />
        </div>
      </fieldset>
    </Formulario>
  );
}

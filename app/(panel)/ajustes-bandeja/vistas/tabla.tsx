"use client";

import { describir, useNombres } from "@/app/bandeja/_componentes/filtros";
import { pestaniaDe, filtrosDe } from "@/app/bandeja/_componentes/vistas";
import { PESTANIAS } from "@/app/bandeja/_componentes/navegacion-bandeja";
import type { Equipo, Vista } from "@/lib/bandeja/tipos";
import type { Consulta, Pagina } from "@/lib/listado";
import { ListaAjustes } from "../lista";
import { eliminarVistaAction } from "./acciones";
import { CONFIG_VISTAS, RUTA_VISTAS } from "./consulta";
import { FormularioVista, ORDENES } from "./formulario";

export function TablaVistas({ lectura, consulta, equipos }: { lectura: Pagina<Vista>; consulta: Consulta; equipos: Equipo[] }) {
  const nombreDeEquipo = (id: string) => equipos.find((e) => e.id === id)?.nombre;
  // Una sola lectura por catálogo para toda la página.
  const nombres = useNombres(lectura.items.map(filtrosDe));
  const resumen = (v: Vista) => {
    const filtros = filtrosDe(v);
    const partes = describir(filtros, { de: (id) => nombres.de(id) ?? nombreDeEquipo(id), recordar: nombres.recordar }).map((f) => f.texto);
    if (filtros.q) partes.push(`Texto: ${filtros.q}`);
    return [PESTANIAS[pestaniaDe(v)].nombre, ...partes].join(" · ");
  };
  return (
    <ListaAjustes<Vista>
      ruta={RUTA_VISTAS}
      config={CONFIG_VISTAS}
      consulta={consulta}
      lectura={lectura}
      nombres={["vista", "vistas"]}
      nombreDe={(v) => v.nombre}
      buscar="Buscar por nombre"
      vacio="Una vista guarda unos filtros para que todo el equipo los tenga a un clic."
      columnas={[
        {
          id: "nombre",
          encabezado: "Vista",
          prioridad: 1,
          ocultable: false,
          orden: "nombre",
          celda: (v) => (
            <div className="flex max-w-md min-w-0 flex-col gap-0.5 whitespace-normal">
              <span className="font-semibold text-ink">{v.nombre}</span>
              <span className="text-xs text-muted-foreground">{resumen(v)}</span>
            </div>
          ),
        },
        { id: "equipo", encabezado: "La ven", prioridad: 2, celda: (v) => (v.equipo_id ? (nombreDeEquipo(v.equipo_id) ?? "Equipo inactivo") : "Todos") },
        { id: "orden", encabezado: "Orden", prioridad: 3, celda: (v) => ORDENES[v.orden_lista] },
      ]}
      formulario={(v, alTerminar, alCancelar) => <FormularioVista key={v?.id ?? "nueva"} vista={v} equipos={equipos} alTerminar={alTerminar} alCancelar={alCancelar} />}
      borrar={{ mensaje: () => "Deja de verse para todos. Las conversaciones no cambian.", accion: eliminarVistaAction }}
    />
  );
}

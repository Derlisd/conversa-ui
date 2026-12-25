"use client";

import type { Equipo, RespuestaRapida } from "@/lib/bandeja/tipos";
import type { Consulta, Pagina } from "@/lib/listado";
import { Seleccion } from "../../ruteo/campos";
import { ListaAjustes } from "../lista";
import { eliminarRespuestaAction } from "./acciones";
import { CONFIG_RESPUESTAS, RUTA_RESPUESTAS } from "./consulta";
import { FormularioRespuesta } from "./formulario";

export function TablaRespuestas({ lectura, consulta, equipos, empresa }: { lectura: Pagina<RespuestaRapida>; consulta: Consulta; equipos: Equipo[]; empresa: string }) {
  const nombreDeEquipo = (id: string | null) => (id ? (equipos.find((e) => e.id === id)?.nombre ?? "Equipo inactivo") : "Toda la empresa");
  return (
    <ListaAjustes<RespuestaRapida>
      ruta={RUTA_RESPUESTAS}
      config={CONFIG_RESPUESTAS}
      consulta={consulta}
      lectura={lectura}
      nombres={["respuesta rápida", "respuestas rápidas"]}
      nombreDe={(r) => `/${r.atajo}`}
      buscar="Buscar por atajo, título o texto"
      vacio="Guardá lo que tu equipo escribe siempre, para mandarlo con un atajo."
      filtros={(ir) => (
        <Seleccion aria-label="Equipo de la respuesta" value={consulta.filtros.equipo_id ?? ""} onChange={(e) => ir({ equipo_id: e.target.value })}>
          <option value="">Todos los equipos</option>
          {equipos.map((e) => (
            <option key={e.id} value={e.id}>
              {e.nombre}
            </option>
          ))}
        </Seleccion>
      )}
      columnas={[
        { id: "atajo", encabezado: "Atajo", prioridad: 1, ocultable: false, orden: "atajo", celda: (r) => <code className="font-semibold text-ink">/{r.atajo}</code> },
        {
          id: "titulo",
          encabezado: "Título y texto",
          prioridad: 1,
          orden: "titulo",
          celda: (r) => (
            <div className="flex max-w-md min-w-0 flex-col gap-0.5 whitespace-normal">
              <span className="font-medium text-ink">{r.titulo}</span>
              <span className="line-clamp-2 text-xs break-words text-muted-foreground">{r.texto}</span>
            </div>
          ),
        },
        { id: "equipo", encabezado: "La usa", prioridad: 3, celda: (r) => nombreDeEquipo(r.equipo_id) },
      ]}
      formulario={(r, alTerminar, alCancelar) => <FormularioRespuesta key={r?.id ?? "nueva"} respuesta={r} equipos={equipos} empresa={empresa} alTerminar={alTerminar} alCancelar={alCancelar} />}
      borrar={{ mensaje: () => "Deja de estar disponible para tu equipo.", accion: eliminarRespuestaAction }}
    />
  );
}

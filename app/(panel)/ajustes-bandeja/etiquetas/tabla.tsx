"use client";

import { useState } from "react";
import { Campo, cn, Input } from "@/components/ui";
import type { Etiqueta } from "@/lib/bandeja/tipos";
import type { EstadoAccion } from "@/lib/formulario";
import type { Consulta, Pagina } from "@/lib/listado";
import { Formulario, ListaAjustes } from "../lista";
import { crearEtiquetaAction, editarEtiquetaAction, eliminarEtiquetaAction } from "./acciones";
import { CONFIG_ETIQUETAS, RUTA_ETIQUETAS } from "./consulta";

/** Son datos que se guardan con la etiqueta, no colores del tema. */
const PALETA = [
  ["azul", "#2563eb"],
  ["celeste", "#0891b2"],
  ["verde", "#16a34a"],
  ["oliva", "#65a30d"],
  ["amarillo", "#ca8a04"],
  ["naranja", "#ea580c"],
  ["rojo", "#dc2626"],
  ["rosa", "#db2777"],
  ["violeta", "#7c3aed"],
  ["gris", "#64748b"],
] as const;
const COLOR = /^#[0-9a-fA-F]{6}$/;

const Muestra = ({ color }: { color: string }) => <span aria-hidden className="size-3.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />;

const usos = (n: number) => (n === 0 ? "No está puesta en ninguna conversación." : `Se quita de ${n} ${n === 1 ? "conversación" : "conversaciones"}.`);

function FormularioEtiqueta({ etiqueta, alTerminar, alCancelar }: { etiqueta?: Etiqueta; alTerminar(r: EstadoAccion): void; alCancelar(): void }) {
  const [nombre, setNombre] = useState(etiqueta?.nombre ?? "");
  const [color, setColor] = useState<string>(etiqueta?.color ?? PALETA[0][1]);
  const datos = { nombre: nombre.trim(), color };
  return (
    <Formulario
      validar={() => {
        if (!datos.nombre) return "Escribí el nombre de la etiqueta.";
        return COLOR.test(color) ? null : "El código de color tiene que ser como #2563eb: un # y seis caracteres.";
      }}
      guardar={(persona) => (etiqueta ? editarEtiquetaAction(persona, etiqueta.id, datos) : crearEtiquetaAction(persona, datos))}
      alTerminar={alTerminar}
      alCancelar={alCancelar}
      textoGuardar={etiqueta ? "Guardar" : "Crear etiqueta"}
    >
      <Campo etiqueta="Nombre" requerido>
        <Input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={40} autoComplete="off" />
      </Campo>
      <div role="group" aria-label="Color" className="flex flex-wrap gap-2">
        {PALETA.map(([n, c]) => (
          <button
            key={c}
            type="button"
            aria-label={`Color ${n}`}
            aria-pressed={color.toLowerCase() === c}
            onClick={() => setColor(c)}
            style={{ backgroundColor: c }}
            className={cn("size-8 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary/60", color.toLowerCase() === c && "ring-2 ring-ink ring-offset-2 ring-offset-surface")}
          />
        ))}
      </div>
      <Campo etiqueta="Código de color" ayuda="Para usar un color propio.">
        <Input value={color} onChange={(e) => setColor(e.target.value.trim())} maxLength={7} autoComplete="off" spellCheck={false} />
      </Campo>
    </Formulario>
  );
}

export function TablaEtiquetas({ lectura, consulta }: { lectura: Pagina<Etiqueta>; consulta: Consulta }) {
  return (
    <ListaAjustes<Etiqueta>
      ruta={RUTA_ETIQUETAS}
      config={CONFIG_ETIQUETAS}
      consulta={consulta}
      lectura={lectura}
      nombres={["etiqueta", "etiquetas"]}
      nombreDe={(e) => e.nombre}
      buscar="Buscar por nombre"
      vacio="Sirven para agrupar conversaciones y encontrarlas después."
      columnas={[
        {
          id: "nombre",
          encabezado: "Etiqueta",
          prioridad: 1,
          ocultable: false,
          orden: "nombre",
          celda: (e) => (
            <span className="flex items-center gap-2 font-semibold whitespace-normal text-ink">
              <Muestra color={e.color} />
              {e.nombre}
            </span>
          ),
        },
        { id: "usos", encabezado: "Conversaciones", prioridad: 2, alinear: "derecha", orden: "usos", celda: (e) => e.usos },
      ]}
      formulario={(e, alTerminar, alCancelar) => <FormularioEtiqueta key={e?.id ?? "nueva"} etiqueta={e} alTerminar={alTerminar} alCancelar={alCancelar} />}
      borrar={{ mensaje: (e) => usos(e.usos), accion: eliminarEtiquetaAction }}
    />
  );
}

"use client";

import { useState } from "react";
import { Campo, Etiqueta, Input, Label, Switch } from "@/components/ui";
import type { ResultadoCierre } from "@/lib/bandeja/tipos";
import type { EstadoAccion } from "@/lib/formulario";
import type { Consulta, Pagina } from "@/lib/listado";
import { Seleccion } from "../../ruteo/campos";
import { Formulario, ListaAjustes } from "../lista";
import { crearResultadoAction, editarResultadoAction, eliminarResultadoAction } from "./acciones";
import { CONFIG_RESULTADOS, RUTA_RESULTADOS } from "./consulta";

function FormularioResultado({ resultado, alTerminar, alCancelar }: { resultado?: ResultadoCierre; alTerminar(r: EstadoAccion): void; alCancelar(): void }) {
  const [nombre, setNombre] = useState(resultado?.nombre ?? "");
  const [orden, setOrden] = useState(String(resultado?.orden ?? 0));
  const [activo, setActivo] = useState(resultado?.activo ?? true);
  const datos = { nombre: nombre.trim(), orden: Number(orden) };
  return (
    <Formulario
      validar={() => {
        if (!datos.nombre) return "Escribí el nombre del resultado.";
        return /^\d{1,5}$/.test(orden) && datos.orden <= 10000 ? null : "El orden es un número entre 0 y 10000.";
      }}
      guardar={(persona) => (resultado ? editarResultadoAction(persona, resultado.id, { ...datos, activo }) : crearResultadoAction(persona, datos))}
      alTerminar={alTerminar}
      alCancelar={alCancelar}
      textoGuardar={resultado ? "Guardar" : "Crear resultado"}
    >
      <Campo etiqueta="Nombre" requerido ayuda="Por ejemplo, cómo terminó la conversación.">
        <Input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={60} autoComplete="off" />
      </Campo>
      <Campo etiqueta="Orden" ayuda="Los números más chicos aparecen primero.">
        <Input inputMode="numeric" value={orden} onChange={(e) => setOrden(e.target.value.trim())} maxLength={5} />
      </Campo>
      {resultado && (
        <Label variante="opcion" className="flex items-center justify-between gap-3">
          Activo
          <Switch checked={activo} onCheckedChange={setActivo} />
        </Label>
      )}
    </Formulario>
  );
}

export function TablaResultados({ lectura, consulta }: { lectura: Pagina<ResultadoCierre>; consulta: Consulta }) {
  return (
    <ListaAjustes<ResultadoCierre>
      ruta={RUTA_RESULTADOS}
      config={CONFIG_RESULTADOS}
      consulta={consulta}
      lectura={lectura}
      nombres={["resultado", "resultados"]}
      genero="m"
      nombreDe={(r) => r.nombre}
      buscar="Buscar por nombre"
      vacio="Se eligen al resolver una conversación, para saber cómo terminó."
      filtros={(ir) => (
        <Seleccion aria-label="Estado del resultado" value={consulta.filtros.activos ?? ""} onChange={(e) => ir({ activos: e.target.value })}>
          <option value="">Todos</option>
          <option value="true">Activos</option>
          <option value="false">Archivados</option>
        </Seleccion>
      )}
      columnas={[
        { id: "nombre", encabezado: "Resultado", prioridad: 1, ocultable: false, orden: "nombre", celda: (r) => <span className="font-semibold whitespace-normal text-ink">{r.nombre}</span> },
        { id: "orden", encabezado: "Orden", prioridad: 3, alinear: "derecha", orden: "orden", celda: (r) => r.orden },
        { id: "estado", encabezado: "Estado", prioridad: 2, celda: (r) => <Etiqueta tono={r.activo ? "ok" : "neutro"}>{r.activo ? "Activo" : "Archivado"}</Etiqueta> },
      ]}
      formulario={(r, alTerminar, alCancelar) => <FormularioResultado key={r?.id ?? "nuevo"} resultado={r} alTerminar={alTerminar} alCancelar={alCancelar} />}
      borrar={{ mensaje: () => "Si ya se usó, queda archivado.", accion: eliminarResultadoAction }}
    />
  );
}

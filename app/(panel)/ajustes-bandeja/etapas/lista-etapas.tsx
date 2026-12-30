"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useState, useTransition } from "react";
import { Button, Campo, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui";
import { Aviso } from "@/componentes/aviso-de-accion";
import type { Etapa } from "@/lib/bandeja/tipos";
import type { EstadoAccion } from "@/lib/formulario";
import { usePersona } from "../../persona";
import { COLOR, PALETA, SelectorDeColor } from "../color";
import { Formulario } from "../lista";
import { crearEtapaAction, editarEtapaAction, eliminarEtapaAction, ordenarEtapasAction } from "./acciones";

/** Los topes de las etapas abiertas, los mismos que la API. */
const MINIMO = 2;
const MAXIMO = 8;

/** Qué hecho trae sola una conversación a la etapa: vale aunque se le cambie el nombre. */
const REGLAS: Record<NonNullable<Etapa["clave"]>, string> = {
  NUEVA: "Acá empieza cada conversación.",
  INTERESADO: "Pasa sola cuando pregunta por un producto o lo busca con el bot.",
  ARMANDO_PEDIDO: "Pasa sola cuando tiene algo en el carrito.",
  ESPERANDO_PAGO: "Pasa sola cuando confirma la compra.",
  GANADA: "Pasa sola cuando se registra el pago. No se puede eliminar.",
  PERDIDA: "Solo la mueve una persona. No se puede eliminar.",
};

export function ListaEtapas({ etapas }: { etapas: Etapa[] }) {
  const persona = usePersona();
  const [editando, setEditando] = useState<Etapa | "nueva" | null>(null);
  const [borrando, setBorrando] = useState<Etapa | null>(null);
  const [aviso, setAviso] = useState<EstadoAccion>({});
  const [ordenando, iniciar] = useTransition();
  const ordenadas = [...etapas].sort((a, b) => a.orden - b.orden);
  const abiertas = ordenadas.filter((e) => e.tipo === "ABIERTA");
  const todas = [...abiertas, ...ordenadas.filter((e) => e.tipo === "GANADA"), ...ordenadas.filter((e) => e.tipo === "PERDIDA")];

  const terminar = (r: EstadoAccion) => {
    setEditando(null);
    setBorrando(null);
    setAviso(r);
  };
  const mover = (lugar: number, paso: -1 | 1) => {
    const ids = abiertas.map((e) => e.id);
    [ids[lugar], ids[lugar + paso]] = [ids[lugar + paso], ids[lugar]];
    setAviso({});
    iniciar(async () => setAviso(await ordenarEtapasAction(persona, ids)));
  };

  return (
    <div className="flex flex-col gap-4">
      <Aviso estado={aviso} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" disabled={abiertas.length >= MAXIMO} onClick={() => setEditando("nueva")}>
          Nueva etapa
        </Button>
        {abiertas.length >= MAXIMO && <p className="text-sm text-muted-foreground">Ya tenés {MAXIMO} etapas abiertas, el máximo.</p>}
      </div>
      <ol aria-label="Etapas, en el orden del tablero" className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-card">
        {todas.map((e, i) => (
          <li key={e.id} className="flex flex-wrap items-center gap-3 px-3 py-3">
            {/* El color lo eligió la empresa: es un dato, no parte del tema. */}
            <span aria-hidden className="h-9 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: e.color }} />
            <span className="flex min-w-48 flex-1 flex-col">
              <span className="font-semibold">{e.nombre}</span>
              <span className="text-xs text-muted-foreground">{e.clave ? REGLAS[e.clave] : "La mueve tu equipo."}</span>
            </span>
            <span className="ml-auto flex items-center gap-1.5">
              {e.tipo === "ABIERTA" && (
                <>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Subir ${e.nombre}`} disabled={ordenando || i === 0} onClick={() => mover(i, -1)}>
                    <ArrowUp aria-hidden />
                  </Button>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Bajar ${e.nombre}`} disabled={ordenando || i === abiertas.length - 1} onClick={() => mover(i, 1)}>
                    <ArrowDown aria-hidden />
                  </Button>
                </>
              )}
              <Button type="button" variant="outline" size="sm" aria-label={`Editar ${e.nombre}`} onClick={() => setEditando(e)}>
                Editar
              </Button>
              {e.tipo === "ABIERTA" && (
                <Button type="button" variant="outline" size="sm" aria-label={`Eliminar ${e.nombre}`} disabled={abiertas.length <= MINIMO} onClick={() => setBorrando(e)}>
                  Eliminar
                </Button>
              )}
            </span>
          </li>
        ))}
      </ol>
      <Dialog open={editando !== null} onOpenChange={(a) => !a && setEditando(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg" aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>{editando === "nueva" ? "Nueva etapa" : "Editar etapa"}</DialogTitle>
          </DialogHeader>
          {editando !== null && <FormularioEtapa etapa={editando === "nueva" ? undefined : editando} alTerminar={terminar} alCancelar={() => setEditando(null)} />}
        </DialogContent>
      </Dialog>
      <Dialog open={borrando !== null} onOpenChange={(a) => !a && setBorrando(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Eliminar la etapa «{borrando?.nombre}»</DialogTitle>
            <DialogDescription>Sus conversaciones no se borran: elegí a qué etapa pasan.</DialogDescription>
          </DialogHeader>
          {borrando && <FormularioBorrar etapa={borrando} destinos={todas.filter((e) => e.id !== borrando.id)} alTerminar={terminar} alCancelar={() => setBorrando(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

type Cierre = { alTerminar(r: EstadoAccion): void; alCancelar(): void };

function FormularioEtapa({ etapa, alTerminar, alCancelar }: Cierre & { etapa?: Etapa }) {
  const [nombre, setNombre] = useState(etapa?.nombre ?? "");
  const [color, setColor] = useState<string>(etapa?.color ?? PALETA[0][1]);
  const datos = { nombre: nombre.trim(), color };
  return (
    <Formulario
      validar={() => {
        if (!datos.nombre) return "Escribí el nombre de la etapa.";
        return COLOR.test(color) ? null : "El código de color tiene que ser como #2563eb: un # y seis caracteres.";
      }}
      guardar={(persona) => (etapa ? editarEtapaAction(persona, etapa.id, datos) : crearEtapaAction(persona, datos))}
      alTerminar={alTerminar}
      alCancelar={alCancelar}
      textoGuardar={etapa ? "Guardar" : "Crear etapa"}
    >
      <Campo etiqueta="Nombre" requerido>
        <Input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={40} autoComplete="off" />
      </Campo>
      <SelectorDeColor color={color} onColor={setColor} />
    </Formulario>
  );
}

function FormularioBorrar({ etapa, destinos, alTerminar, alCancelar }: Cierre & { etapa: Etapa; destinos: Etapa[] }) {
  const [destino, setDestino] = useState("");
  return (
    <Formulario validar={() => (destino ? null : "Elegí a qué etapa pasan.")} guardar={(persona) => eliminarEtapaAction(persona, etapa.id, destino)} alTerminar={alTerminar} alCancelar={alCancelar} textoGuardar="Eliminar la etapa">
      <Select value={destino} onValueChange={setDestino}>
        <SelectTrigger aria-label="Pasar sus conversaciones a" className="w-full">
          <SelectValue placeholder="Pasar sus conversaciones a…" />
        </SelectTrigger>
        <SelectContent>
          {destinos.map((e) => (
            <SelectItem key={e.id} value={e.id}>
              {e.nombre}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Formulario>
  );
}

"use client";

import { useState } from "react";
import { Button, Campo, Input, Label, Nota } from "@/components/ui";
import type { BotDelPanel, PlantillaDelBot } from "@/lib/panel";
import { armarInformacion, armarInstrucciones, datosConocidos, datosQueAplican, funcionesElegidas, horarioEnPalabras, TRATOS, tratoDe, type Trato } from "@/lib/textos-bot";

export type TextosArmados = { instrucciones: string; informacion: string; herramientas: string[] };

const TITULO = "mb-2 font-mono text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase";

/**
 * Escribe «Información del negocio» e «Instrucciones» a partir de lo que la empresa quiere que haga el bot. Sus campos no llevan
 * `name`: no viajan con el formulario; lo que se guarda son los dos textos, a la vista y editables. Va con `key={rubro}`.
 */
export function AsistenteTextosBot({ plantilla, horario, pagos, entregas, instrucciones, informacion, conPersonalidad = false, alArmar }: { /** El trato se elige en la tarjeta «Personalidad»: acá no se pregunta. */ conPersonalidad?: boolean; plantilla: PlantillaDelBot; horario: BotDelPanel["horario"]; pagos: string[]; entregas: string[]; instrucciones: string; informacion: string; alArmar: (t: TextosArmados) => void }) {
  const funciones = plantilla.funciones ?? [];
  const [elegidas, setElegidas] = useState<string[]>(() => funciones.filter((f) => f.sugerida).map((f) => f.clave));
  const [trato, setTrato] = useState<Trato>(() => tratoDe(instrucciones));
  const [valores, setValores] = useState<Record<string, string>>(() => datosConocidos(plantilla.datos ?? [], informacion, { horario: horarioEnPalabras(horario), pagos: pagos.join(", "), entregas: entregas.join(", ") }));
  const datos = datosQueAplican(plantilla, elegidas);
  const vacios = datos.filter((d) => !valores[d.clave]?.trim());
  const armar = () =>
    alArmar({
      instrucciones: armarInstrucciones(plantilla, elegidas, conPersonalidad ? null : trato),
      informacion: armarInformacion(informacion, datos, valores),
      herramientas: [...new Set(funcionesElegidas(plantilla, elegidas).flatMap((f) => f.herramientas))],
    });
  return (
    <div role="group" aria-label="Armar los textos" className="flex flex-col gap-5 rounded-xl border border-line p-4">
      <fieldset className="min-w-0">
        <legend className={TITULO}>¿Qué va a hacer el bot?</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {funciones.map((f) => (
            <Label key={f.clave} variante="opcion" className="cursor-pointer items-start">
              <input type="checkbox" checked={elegidas.includes(f.clave)} onChange={() => setElegidas((e) => (e.includes(f.clave) ? e.filter((c) => c !== f.clave) : [...e, f.clave]))} className="mt-0.5 size-4 shrink-0 accent-primary" />
              <span className="min-w-0">
                {f.nombre}
                <span className="mt-0.5 block text-xs font-normal text-muted-foreground">{f.descripcion}</span>
              </span>
            </Label>
          ))}
        </div>
      </fieldset>
      {conPersonalidad ? null : <fieldset className="min-w-0">
        <legend className={TITULO}>¿Cómo trata al cliente?</legend>
        <div className="flex flex-wrap gap-5">
          {TRATOS.map((t) => (
            <Label key={t} variante="opcion" className="cursor-pointer">
              <input type="radio" checked={trato === t} onChange={() => setTrato(t)} className="size-4 accent-primary" />
              De {t}
            </Label>
          ))}
        </div>
      </fieldset>}
      <fieldset className="min-w-0">
        <legend className={TITULO}>Datos de tu negocio</legend>
        <p className="mb-3 text-xs text-muted-foreground">Completamos lo que ya sabemos; revisalo. Lo que dejes vacío no se agrega: si se lo preguntan, el bot dice que no tiene el dato y ofrece una persona.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {datos.map((d) => (
            <Campo key={d.clave} etiqueta={d.etiqueta}>
              <Input
                value={valores[d.clave] ?? ""}
                maxLength={600}
                placeholder={`Ej.: ${d.ejemplo}`}
                onChange={(e) => setValores((v) => ({ ...v, [d.clave]: e.target.value }))}
                // Enter guardaría todo el formulario antes de armar los textos.
                onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
              />
            </Campo>
          ))}
        </div>
      </fieldset>
      {vacios.length > 0 ? <Nota tono="warn">Sin completar: {vacios.map((d) => d.etiqueta).join(", ")}.</Nota> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" onClick={armar} disabled={elegidas.length === 0}>
          Escribir los textos
        </Button>
        <p className="min-w-0 flex-1 basis-56 text-xs text-muted-foreground">Reemplaza las instrucciones, actualiza la información y deja prendidas solo las herramientas que hacen falta. No se guarda hasta que toques «Guardar cambios».</p>
      </div>
    </div>
  );
}

"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Button, Campo, Card, CardContent, CardDescription, CardHeader, CardTitle, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Switch } from "@/components/ui";
import { Aviso } from "@/componentes/aviso-de-accion";
import type { AjustesGuia } from "@/lib/guia-venta";
import { usePersona } from "../../persona";
import { guardarAjustesDeGuiaAction, type EstadoGuiaAccion } from "./acciones";

function Numero({ etiqueta, ayuda, valor, hasta, onValor, error }: { etiqueta: string; ayuda: string; valor: number; hasta: number; onValor(v: number): void; error?: string }) {
  return (
    <Campo etiqueta={etiqueta} ayuda={ayuda} error={error}>
      <Select value={String(valor)} onValueChange={(v) => onValor(Number(v))}>
        <SelectTrigger className="w-24">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {Array.from({ length: hasta }, (_, i) => String(i + 1)).map((n) => (
            <SelectItem key={n} value={n}>
              {n}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Campo>
  );
}

/** Cuánto ofrece y cuánto pregunta, para todas las categorías. */
export function Ajustes({ ajustes }: { ajustes: AjustesGuia }) {
  const persona = usePersona();
  const [valor, setValor] = useState(ajustes);
  const [estado, setEstado] = useState<EstadoGuiaAccion>({});
  const [enviando, iniciar] = useTransition();
  const poner = (cambio: Partial<AjustesGuia>) => {
    setEstado({});
    setValor((v) => ({ ...v, ...cambio }));
  };
  const errorDe = (campo: string) => (estado.campo?.includes(campo) ? estado.error : undefined);
  const conCampo = ["max_opciones", "preguntar_antes", "max_preguntas"].some(errorDe);
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    iniciar(async () => setEstado(await guardarAjustesDeGuiaAction(persona, valor)));
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Cómo ofrece</h2>
        </CardTitle>
        <CardDescription>Vale para todas las categorías.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={enviar} className="flex flex-col gap-4">
          <Numero etiqueta="Opciones por vez" ayuda="Cuántos productos muestra en cada respuesta." valor={valor.max_opciones} hasta={5} onValor={(v) => poner({ max_opciones: v })} error={errorDe("max_opciones")} />
          <div className="flex items-start gap-3">
            <Switch id="guia-preguntar-antes" checked={valor.preguntar_antes} onCheckedChange={(on) => poner({ preguntar_antes: on })} className="mt-0.5" />
            <div className="flex min-w-0 flex-col gap-1">
              <Label variante="opcion" htmlFor="guia-preguntar-antes">
                Preguntar antes de ofrecer
              </Label>
              <p className="text-xs text-muted-foreground">Cuando hay más opciones que las de arriba y el cliente no dijo qué necesita.</p>
              {errorDe("preguntar_antes") && (
                <p role="alert" className="text-xs text-bad-ink">
                  {errorDe("preguntar_antes")}
                </p>
              )}
            </div>
          </div>
          <Numero etiqueta="Preguntas seguidas" ayuda="Como máximo, antes de mostrar algo." valor={valor.max_preguntas} hasta={3} onValor={(v) => poner({ max_preguntas: v })} error={errorDe("max_preguntas")} />
          <Aviso estado={conCampo ? {} : estado} />
          <Button type="submit" className="self-start" disabled={enviando}>
            {enviando ? "Guardando…" : "Guardar ajustes"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

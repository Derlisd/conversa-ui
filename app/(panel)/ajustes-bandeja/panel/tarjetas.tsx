"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useState, useTransition } from "react";
import { Button, Card, CardContent, Switch } from "@/components/ui";
import type { ConfigBandeja } from "@/lib/bandeja/ajustes";
import type { TarjetaPanel } from "@/lib/bandeja/tipos";
import type { EstadoAccion } from "@/lib/formulario";
import { Aviso } from "../aviso";
import { guardarTarjetasAction } from "./acciones";

const NOMBRES: Record<TarjetaPanel, string> = {
  cliente: "Cliente",
  carrito: "Carrito",
  descuento: "Descuento",
  pedidos: "Pedidos",
  oportunidad: "Oportunidad",
  seguimientos: "Seguimientos",
  resumenes: "Resúmenes anteriores",
  ruteo: "Historial de ruteo",
  costo: "Costo (solo administradores)",
};

export function Tarjetas({ tarjetas }: { tarjetas: ConfigBandeja["tarjetas"] }) {
  const [lista, setLista] = useState(tarjetas);
  const [aviso, setAviso] = useState<EstadoAccion>({});
  const [enviando, iniciar] = useTransition();
  const cambiar = (nueva: ConfigBandeja["tarjetas"]) => {
    setAviso({});
    setLista(nueva);
  };
  const mover = (i: number, paso: 1 | -1) => {
    const copia = [...lista];
    [copia[i], copia[i + paso]] = [copia[i + paso], copia[i]];
    cambiar(copia);
  };
  return (
    <div className="flex max-w-xl flex-col gap-4">
      <Card className="py-2">
        <CardContent>
          <ul aria-label="Tarjetas del panel, en orden" className="divide-y divide-line">
            {lista.map((t, i) => {
              const nombre = NOMBRES[t.clave] ?? t.clave;
              return (
                <li key={t.clave} className="flex items-center gap-3 py-2">
                  <Switch aria-label={`Mostrar ${nombre}`} checked={t.activa} onCheckedChange={(v) => cambiar(lista.map((x) => (x.clave === t.clave ? { ...x, activa: v } : x)))} />
                  <span className={t.activa ? "min-w-0 flex-1 text-sm font-medium text-ink" : "min-w-0 flex-1 text-sm text-muted-foreground"}>{nombre}</span>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Subir ${nombre}`} disabled={i === 0} onClick={() => mover(i, -1)}>
                    <ArrowUp aria-hidden />
                  </Button>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Bajar ${nombre}`} disabled={i === lista.length - 1} onClick={() => mover(i, 1)}>
                    <ArrowDown aria-hidden />
                  </Button>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
      <Aviso estado={aviso} />
      <div>
        <Button type="button" disabled={enviando} onClick={() => iniciar(async () => setAviso(await guardarTarjetasAction(lista)))}>
          {enviando ? "Guardando…" : "Guardar"}
        </Button>
      </div>
    </div>
  );
}

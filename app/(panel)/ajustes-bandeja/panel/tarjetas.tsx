"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useState, useTransition } from "react";
import { Button, Card, CardContent, Nota, Switch } from "@/components/ui";
import type { ConfigBandeja } from "@/lib/bandeja/ajustes";
import type { TarjetaPanel } from "@/lib/bandeja/tipos";
import type { EstadoAccion } from "@/lib/formulario";
import { Aviso } from "@/componentes/aviso-de-accion";
import { usePersona } from "../../persona";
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

const iguales = (a: ConfigBandeja["tarjetas"], b: ConfigBandeja["tarjetas"]) => a.length === b.length && a.every((t, i) => t.clave === b[i].clave && t.activa === b[i].activa);

export function Tarjetas({ tarjetas }: { tarjetas: ConfigBandeja["tarjetas"] }) {
  const persona = usePersona();
  /** `base`: lo último leído; contra eso se mide si toqué algo. */
  const [base, setBase] = useState(tarjetas);
  const [lista, setLista] = useState(tarjetas);
  const [ajeno, setAjeno] = useState(false);
  const [aviso, setAviso] = useState<EstadoAccion>({});
  const [enviando, iniciar] = useTransition();
  if (!iguales(base, tarjetas)) {
    setBase(tarjetas);
    if (iguales(lista, base) || iguales(lista, tarjetas)) {
      setLista(tarjetas);
      setAjeno(false);
    } else setAjeno(true);
  }
  const hayCambios = !iguales(lista, base);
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
      {ajeno && (
        <Nota tono="warn">
          El panel cambió mientras lo editabas. Si guardás, se reemplaza por lo que ves acá.{" "}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              cambiar(base);
              setAjeno(false);
            }}
          >
            Descartar mis cambios
          </Button>
        </Nota>
      )}
      <Aviso estado={aviso} />
      <div>
        <Button
          type="button"
          disabled={enviando || !hayCambios}
          onClick={() =>
            iniciar(async () => {
              const r = await guardarTarjetasAction(persona, lista, base);
              setAviso(r);
              if (r.hecho) setAjeno(false);
            })
          }
        >
          {enviando ? "Guardando…" : "Guardar"}
        </Button>
      </div>
    </div>
  );
}

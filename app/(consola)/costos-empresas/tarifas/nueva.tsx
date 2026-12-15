"use client";

import { useActionState, useState } from "react";
import { BotonEnviar, Campo, Input, Nota, Textarea } from "@/components/ui";
import { CATEGORIAS_META, ETIQUETA_TIPO_TARIFA, TIPOS_TARIFA, etiquetaCategoria, type TipoTarifa } from "@/lib/costos-operador";
import { crearTarifa, type EstadoTarifa } from "../acciones";

const SELECT = "h-10 w-full rounded-lg border border-line bg-surface px-2 text-sm text-ink";
const VACIO = { clave: "", precio_entrada: "", precio_salida: "", gratis_por_mes: "", moneda: "USD", vigente_desde: "", prefijos: "", mercado: "", nota: "" };

/**
 * Alta de una tarifa. Los campos cambian con el tipo: IA (por millón de unidades de texto), Meta (por mensaje entregado, con mercado y
 * prefijos telefónicos) o tipo de cambio. Todo es controlado: un error de la API no borra lo escrito, y cada error va junto a su campo.
 */
export function NuevaTarifa() {
  const [estado, enviar] = useActionState<EstadoTarifa, FormData>(crearTarifa, {});
  const [tipo, setTipo] = useState<TipoTarifa>("META");
  const [v, setV] = useState(VACIO);
  const [visto, setVisto] = useState(estado);
  // React 19 reinicia el formulario tras cada acción y deja los `<select>` en su primera opción: se remontan para que vuelvan a su valor.
  const [ronda, setRonda] = useState(0);
  if (visto !== estado) {
    setVisto(estado);
    setRonda((r) => r + 1);
    if (estado.hecho) setV(VACIO);
  }
  const f = (k: keyof typeof VACIO) => ({ name: k, value: v[k], onChange: (e: { target: { value: string } }) => setV((p) => ({ ...p, [k]: e.target.value })) });
  const err = (k: string) => (estado.campo === k ? estado.error : undefined);
  return (
    <form action={enviar} className="grid max-w-3xl gap-4 @sm:grid-cols-2">
      {estado.error && !estado.campo ? <Nota tono="bad" className="col-span-full">{estado.error}</Nota> : null}
      {estado.hecho ? (
        <div role="status" className="col-span-full rounded-xl bg-ok-soft px-3 py-2.5 text-[13px] text-ok-ink">
          {estado.hecho}
        </div>
      ) : null}
      <Campo etiqueta="Tipo de tarifa" error={err("tipo")}>
        <select key={`t${ronda}`} name="tipo" aria-label="Tipo de tarifa" defaultValue={tipo} onChange={(e) => {
            setTipo(e.target.value as TipoTarifa);
            setV((p) => ({ ...p, clave: "" }));
          }} className={SELECT}>
          {TIPOS_TARIFA.map((t) => (
            <option key={t} value={t}>
              {ETIQUETA_TIPO_TARIFA[t]}
            </option>
          ))}
        </select>
      </Campo>
      {tipo === "META" ? (
        <Campo etiqueta="Categoría de Meta" error={err("clave")}>
          <select key={`c${ronda}`} name="clave" defaultValue={v.clave} onChange={(e) => setV((p) => ({ ...p, clave: e.target.value }))} aria-label="Categoría de Meta" className={SELECT}>
            <option value="">Elegí una categoría</option>
            {CATEGORIAS_META.map((c) => (
              <option key={c} value={c}>
                {etiquetaCategoria(c)}
              </option>
            ))}
          </select>
        </Campo>
      ) : (
        <Campo etiqueta={tipo === "IA" ? "Modelo" : "Par de monedas"} error={err("clave")} ayuda={tipo === "IA" ? "Tal como lo informa el proveedor, por ejemplo openai/gpt-4o-mini." : "Moneda de origen / moneda de destino, por ejemplo USD/PYG."}>
          <Input {...f("clave")} type="text" autoComplete="off" className="font-mono" />
        </Campo>
      )}
      <Campo etiqueta={tipo === "IA" ? "Precio de entrada (por millón)" : tipo === "META" ? "Precio por mensaje entregado" : "Cuánto vale una unidad"} error={err("precio_entrada")} ayuda="Con coma o punto decimal.">
        <Input {...f("precio_entrada")} type="text" inputMode="decimal" autoComplete="off" className="font-mono" />
      </Campo>
      {tipo === "IA" ? (
        <Campo etiqueta="Precio de salida (por millón)" error={err("precio_salida")} ayuda="Vacío si el proveedor cobra lo mismo.">
          <Input {...f("precio_salida")} type="text" inputMode="decimal" autoComplete="off" className="font-mono" />
        </Campo>
      ) : null}
      <Campo etiqueta="Moneda" error={err("moneda")} ayuda="Tres letras, por ejemplo USD.">
        <Input {...f("moneda")} type="text" autoComplete="off" maxLength={3} className="font-mono uppercase" />
      </Campo>
      <Campo etiqueta="Rige desde" error={err("vigente_desde")} ayuda="Una tarifa nueva no cambia lo ya calculado.">
        <Input {...f("vigente_desde")} type="date" />
      </Campo>
      {tipo === "META" ? (
        <>
          <Campo etiqueta="Mercado" error={err("mercado")} ayuda="Opcional, para reconocerla en la lista (por ejemplo Paraguay).">
            <Input {...f("mercado")} type="text" autoComplete="off" />
          </Campo>
          <Campo etiqueta="Prefijos telefónicos" error={err("prefijos")} ayuda="De 1 a 4 dígitos, separados por coma (595, 54). Gana el prefijo más largo. Vacío vale para cualquier destino.">
            <Input {...f("prefijos")} type="text" autoComplete="off" className="font-mono" />
          </Campo>
          <Campo etiqueta="Mensajes gratis por mes" error={err("gratis_por_mes")} ayuda="Opcional. Solo si Meta da mensajes gratis en esa categoría.">
            <Input {...f("gratis_por_mes")} type="text" inputMode="numeric" autoComplete="off" className="font-mono" />
          </Campo>
        </>
      ) : null}
      <Campo etiqueta="Nota" error={err("nota")} ancho ayuda="Opcional: de dónde sacaste el precio (por ejemplo, la fecha de la tabla de Meta).">
        <Textarea {...f("nota")} rows={2} maxLength={500} />
      </Campo>
      <div className="col-span-full">
        <BotonEnviar enCurso="Guardando…">Guardar tarifa</BotonEnviar>
      </div>
    </form>
  );
}

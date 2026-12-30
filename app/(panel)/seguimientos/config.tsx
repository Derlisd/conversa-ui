"use client";

import { useActionState, useState, useTransition, type FormEvent } from "react";
import { BotonEnviar, Campo, Input, Label, Nota, Switch } from "@/components/ui";
import { TextoDeError } from "@/componentes/aviso-de-accion";
import { DIAS_DEL_BOT } from "@/lib/bot-constantes";
import type { DiaDelBot } from "@/lib/panel";
import { causaDePausa, textoDeHoras, type ConfigSeguimiento, type MotivoConfig } from "@/lib/seguimiento";
import { Seccion } from "../costos/seccion";
import { useAccionDeLaPersona } from "../persona";
import { reactivarMotivoAction, guardarConfigAction, type EstadoConfig } from "./acciones";

const NOMBRE_DEL_DIA: Record<DiaDelBot, string> = { lun: "Lunes", mar: "Martes", mie: "Miércoles", jue: "Jueves", vie: "Viernes", sab: "Sábado", dom: "Domingo" };
const POR_DEFECTO = [{ desde: "09:00", hasta: "20:00" }];

/** El aviso rojo de un recordatorio pausado por la calidad del número, con su causa y «Reactivar». */
function AvisoDePausa({ motivo }: { motivo: MotivoConfig }) {
  const [estado, enviar] = useActionState(useAccionDeLaPersona(reactivarMotivoAction, motivo.clave), {});
  return (
    <form action={enviar} className="flex flex-col gap-2">
      <Nota tono="bad">
        <b>«{motivo.nombre}» está pausado.</b> {causaDePausa(motivo.pausado?.causa ?? "")} Si las bajas siguen altas, lo volvemos a pausar solos.
      </Nota>
      {estado.error ? <Nota tono="bad"><TextoDeError estado={estado} /></Nota> : null}
      {estado.hecho ? (
        <div role="status" className="rounded-xl bg-ok-soft px-3 py-2.5 text-[13px] text-ok-ink">
          {estado.hecho}
        </div>
      ) : null}
      <div>
        <BotonEnviar enCurso="Reactivando…">Reactivar</BotonEnviar>
      </div>
    </form>
  );
}

function Motivo({ m, aviso }: { m: MotivoConfig; aviso: string | null }) {
  const editable = m.disponible !== false && !m.pausado && !m.requiere;
  const [activo, setActivo] = useState(m.activo);
  const id = `seg-motivo-${m.clave}`;
  const horas = textoDeHoras(m.intentos_horas);
  return (
    <div className="flex flex-col gap-3 rounded-xl border p-4">
      <input type="hidden" name="motivo" value={m.clave} />
      {editable ? <input type="hidden" name={`motivo_${m.clave}_editable`} value="on" /> : null}
      {editable && m.activo ? <input type="hidden" name={`motivo_${m.clave}_activo_antes`} value="on" /> : null}
      {editable && activo ? <input type="hidden" name={`motivo_${m.clave}_activo`} value="on" /> : null}
      <div className="flex items-start gap-3">
        <Switch id={id} checked={m.pausado || m.requiere ? false : activo} disabled={!editable} onCheckedChange={setActivo} className="mt-0.5" />
        <Label variante="opcion" htmlFor={id}>
          {m.nombre}
        </Label>
      </div>
      {editable && activo && aviso ? <Nota tono="warn">{aviso}</Nota> : null}
      {m.disponible === false ? <p className="ps-11 text-xs text-muted-foreground">Todavía no está disponible.</p> : null}
      {m.disponible !== false && m.requiere ? <p className="ps-11 text-xs text-muted-foreground">Requiere {m.requiere.nombre}: prendé esa habilidad en Bot › Habilidades.</p> : null}
      {m.pausado ? <p className="ps-11 text-xs text-muted-foreground">Pausado: reactivalo con el botón de arriba.</p> : null}
      <div className="ps-11">
        {/* Solo si se puede editar: el campo deshabilitado no viaja, y con el valor anterior solo la acción leería «borró las horas». */}
        {editable ? <input type="hidden" name={`motivo_${m.clave}_horas_antes`} value={horas} /> : null}
        <Campo etiqueta="Cuántas horas después del último mensaje del cliente" ayuda="Hasta 3 horas, de menor a mayor y entre 1 y 47, separadas por coma. Dejalo vacío para usar las habituales. Si el horario no deja salir antes de las 24 horas, el recordatorio sale como mensaje de marketing de Meta.">
          <Input name={`motivo_${m.clave}_horas`} type="text" inputMode="numeric" autoComplete="off" defaultValue={horas} disabled={!editable} className="w-40" />
        </Campo>
      </div>
    </div>
  );
}

/** La configuración de los recordatorios: por motivo (encendido y horas), horario y tope por cliente. */
export function ConfigSeguimientoForm({ config, avisoCarrito = null }: { config: ConfigSeguimiento; avisoCarrito?: string | null }) {
  const [estado, enviar] = useActionState<EstadoConfig, FormData>(useAccionDeLaPersona(guardarConfigAction), {});
  const [guardando, empezar] = useTransition();
  /**
   * El envío es manual (no `<form action>`): React vacía el formulario cuando termina una acción, y los controles de acá
   * (interruptores y horario) viven en estado; vaciado el DOM, quedaban mostrando una cosa y valiendo otra.
   */
  const alEnviar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    empezar(() => enviar(datos));
  };
  const [propio, setPropio] = useState(config.horario !== null && Object.keys(config.horario).length > 0);
  const efectivo = config.horario_efectivo ?? config.horario ?? {};
  const base = propio ? (config.horario && Object.keys(config.horario).length > 0 ? config.horario : efectivo) : efectivo;
  const [cerrados, setCerrados] = useState<Record<string, boolean>>(() => Object.fromEntries(DIAS_DEL_BOT.map((d) => [d, !base[d]?.length])));
  const pausados = config.motivos.filter((m) => m.pausado);
  return (
    <Seccion id="configuracion" titulo="Configuración" ayuda="Cuándo y cuántas veces le recordamos a un cliente lo que dejó pendiente. Cada recordatorio se arma con el precio de ese momento.">
      {pausados.map((m) => (
        <AvisoDePausa key={m.clave} motivo={m} />
      ))}
      <form onSubmit={alEnviar} className="flex max-w-3xl flex-col gap-5">
        {estado.error ? <Nota tono="bad"><TextoDeError estado={estado} /></Nota> : null}
        {estado.hecho ? (
          <div role="status" className="rounded-xl bg-ok-soft px-3 py-2.5 text-[13px] text-ok-ink">
            {estado.hecho}
          </div>
        ) : null}
        {config.motivos.map((m) => (
          <Motivo key={m.clave} m={m} aviso={m.clave === "CARRITO" ? avisoCarrito : null} />
        ))}

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-sm font-medium text-ink">Horario para enviar recordatorios</legend>
          <input type="hidden" name="horario_modo" value={propio ? "propio" : "bot"} />
          <input type="hidden" name="horario_modo_antes" value={config.horario !== null && Object.keys(config.horario).length > 0 ? "propio" : "bot"} />
          <label className="flex items-start gap-2 text-sm">
            <input type="radio" name="ui_horario" checked={!propio} onChange={() => setPropio(false)} className="mt-1" />
            <span>
              Usar el horario de atención del bot
              <span className="block text-xs text-muted-foreground">Si el bot no tiene horario, salen de lunes a sábado de 9 a 20.</span>
            </span>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="radio" name="ui_horario" checked={propio} onChange={() => setPropio(true)} className="mt-1" />
            <span>Elegir un horario propio para los recordatorios</span>
          </label>
          {propio ? (
            <div className="flex flex-col gap-3 ps-6">
              {DIAS_DEL_BOT.map((dia) => {
                const rangos = base[dia]?.length ? base[dia] : POR_DEFECTO;
                return (
                  <div key={dia} className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <span className="w-24 text-sm text-ink">{NOMBRE_DEL_DIA[dia]}</span>
                    {rangos.map((rango, i) => (
                      <span key={i} className="flex items-center gap-2">
                        <Input type="time" name={`${dia}_desde`} defaultValue={rango.desde} disabled={cerrados[dia]} aria-label={`${NOMBRE_DEL_DIA[dia]}, desde`} className="w-32" />
                        <span aria-hidden className="text-muted-foreground">a</span>
                        <Input type="time" name={`${dia}_hasta`} defaultValue={rango.hasta} disabled={cerrados[dia]} aria-label={`${NOMBRE_DEL_DIA[dia]}, hasta`} className="w-32" />
                      </span>
                    ))}
                    <span className="flex items-center gap-2">
                      {cerrados[dia] ? <input type="hidden" name={`${dia}_cerrado`} value="on" /> : null}
                      <Switch id={`seg-${dia}-abierto`} size="sm" checked={!cerrados[dia]} onCheckedChange={(on) => setCerrados((c) => ({ ...c, [dia]: !on }))} />
                      <Label variante="opcion" htmlFor={`seg-${dia}-abierto`}>
                        Abierto
                      </Label>
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="ps-6 text-xs text-muted-foreground">Hoy rige: {resumenDeHorario(efectivo)}.</p>
          )}
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium text-ink">Máximo de recordatorios por cliente cada 7 días</legend>
          <input type="hidden" name="tope_antes" value={String(config.tope_por_contacto_7d)} />
          {([1, 2] as const).map((n) => (
            <label key={n} className="flex items-start gap-2 text-sm">
              <input type="radio" name="tope" value={String(n)} defaultChecked={config.tope_por_contacto_7d === n} className="mt-1" />
              <span>
                {n === 1 ? "1 recordatorio" : "2 recordatorios"}
                {n === 2 ? <span className="block text-xs text-muted-foreground">Cuenta todos los tipos juntos. Con 1 cuidás más el número.</span> : null}
              </span>
            </label>
          ))}
        </fieldset>

        <div>
          <BotonEnviar disabled={guardando}>
            {guardando ? "Guardando…" : "Guardar cambios"}
          </BotonEnviar>
        </div>
      </form>
    </Seccion>
  );
}

/** «Lun a vie 09:00–20:00 · Sáb 09:00–13:00»: una línea con el horario que rige. */
export function resumenDeHorario(h: NonNullable<ConfigSeguimiento["horario"]>): string {
  const partes: string[] = [];
  for (const dia of DIAS_DEL_BOT) {
    const r = h[dia];
    if (r?.length) partes.push(`${NOMBRE_DEL_DIA[dia]} ${r.map((x) => `${x.desde}–${x.hasta}`).join(" y ")}`);
  }
  return partes.length ? partes.join(" · ") : "sin días cargados";
}

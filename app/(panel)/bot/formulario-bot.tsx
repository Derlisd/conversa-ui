"use client";

import { useActionState, useState } from "react";
import { BotonEnvio } from "@/componentes/boton-envio";
import { DIAS_DEL_BOT, type BotDelPanel, type DiaDelBot } from "@/lib/panel";
import estilos from "../accesos.module.css";
import { guardarBotAction, MAX_INSTRUCCIONES, type EstadoBot } from "./acciones";

const NOMBRE_DEL_DIA: Record<DiaDelBot, string> = { lun: "Lunes", mar: "Martes", mie: "Miércoles", jue: "Jueves", vie: "Viernes", sab: "Sábado", dom: "Domingo" };

export function FormularioBot({ bot }: { bot: BotDelPanel }) {
  const [estado, accion] = useActionState<EstadoBot, FormData>(guardarBotAction, {});
  const [instrucciones, setInstrucciones] = useState(bot.instrucciones);
  const [cerrados, setCerrados] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(DIAS_DEL_BOT.map((d) => [d, !bot.horario[d]?.[0]])),
  );
  return (
    <form action={accion} className={estilos.formulario}>
      {estado.error ? (
        <p role="alert" className={estilos.aviso}>
          {estado.error}
        </p>
      ) : null}
      {estado.guardado ? <p role="status">Cambios guardados.</p> : null}
      <div className={estilos.campo}>
        <label className={estilos.casilla}>
          <input type="checkbox" name="activo" defaultChecked={bot.activo && bot.erp_vinculado} disabled={!bot.erp_vinculado} />
          Bot activo
        </label>
        {bot.erp_vinculado ? null : <p className={estilos.nota}>Primero vinculá el ERP desde Novasis.</p>}
      </div>
      <div className={estilos.campo}>
        <label className={estilos.etiqueta} htmlFor="bot-instrucciones">
          Instrucciones para el bot
        </label>
        <textarea
          id="bot-instrucciones"
          name="instrucciones"
          rows={6}
          maxLength={MAX_INSTRUCCIONES}
          value={instrucciones}
          onChange={(e) => setInstrucciones(e.target.value)}
          className={estilos.entrada}
        />
        <span className={estilos.nota}>
          {instrucciones.length}/{MAX_INSTRUCCIONES}
        </span>
      </div>
      <fieldset className={estilos.campo}>
        <legend className={estilos.etiqueta}>Horario de atención</legend>
        {DIAS_DEL_BOT.map((dia) => {
          const rango = bot.horario[dia]?.[0];
          return (
            <div key={dia} className={estilos.casilla}>
              <span>{NOMBRE_DEL_DIA[dia]}</span>
              <input type="time" name={`${dia}_desde`} defaultValue={rango?.desde ?? "08:00"} disabled={cerrados[dia]} aria-label={`${NOMBRE_DEL_DIA[dia]}, desde`} className={estilos.entrada} />
              <input type="time" name={`${dia}_hasta`} defaultValue={rango?.hasta ?? "17:00"} disabled={cerrados[dia]} aria-label={`${NOMBRE_DEL_DIA[dia]}, hasta`} className={estilos.entrada} />
              <label className={estilos.casilla}>
                <input type="checkbox" name={`${dia}_cerrado`} checked={cerrados[dia]} onChange={(e) => setCerrados((c) => ({ ...c, [dia]: e.target.checked }))} />
                Cerrado
              </label>
            </div>
          );
        })}
      </fieldset>
      <BotonEnvio enCurso="Guardando…" className={estilos.primario}>
        Guardar cambios
      </BotonEnvio>
    </form>
  );
}

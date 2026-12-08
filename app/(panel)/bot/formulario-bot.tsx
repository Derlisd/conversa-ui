"use client";

import { useActionState, useState } from "react";
import { BotonEnvio } from "@/componentes/boton-envio";
import { DIAS_DEL_BOT, RUBROS_DEL_BOT } from "@/lib/bot-constantes";
import type { BotDelPanel, DiaDelBot, PlantillaDelBot, RubroDelBot } from "@/lib/panel";
import estilos from "../accesos.module.css";
import { guardarBotAction, type EstadoBot } from "./acciones";
import { MAX_INFORMACION, MAX_INSTRUCCIONES } from "./limites";

const NOMBRE_DEL_DIA: Record<DiaDelBot, string> = { lun: "Lunes", mar: "Martes", mie: "Miércoles", jue: "Jueves", vie: "Viernes", sab: "Sábado", dom: "Domingo" };

const NOMBRE_DEL_RUBRO: Record<RubroDelBot, string> = { COMERCIO: "Comercio", GASTRONOMIA: "Gastronomía", SERVICIOS: "Servicios", SALUD: "Salud", OTRO: "Otro" };

export function FormularioBot({ bot, plantillas }: { bot: BotDelPanel; plantillas: Partial<Record<RubroDelBot, PlantillaDelBot>> }) {
  const [estado, accion] = useActionState<EstadoBot, FormData>(guardarBotAction, {});
  const [rubro, setRubro] = useState<RubroDelBot>(bot.rubro);
  const [instrucciones, setInstrucciones] = useState(bot.instrucciones);
  const [informacion, setInformacion] = useState(bot.informacion);
  const [prendidas, setPrendidas] = useState<string[]>(bot.herramientas);
  const plantilla = plantillas[rubro];
  const usarPlantilla = () => {
    if (!plantilla) return;
    setInstrucciones(plantilla.instrucciones);
    setInformacion(plantilla.informacion);
    // Las que la plantilla sugiere pero no están disponibles no se prenden; las no disponibles ya prendidas se conservan.
    const disponibles = new Set(bot.herramientas_disponibles.filter((h) => h.disponible).map((h) => h.nombre));
    const conservadas = bot.herramientas_disponibles.filter((h) => !h.disponible && prendidas.includes(h.nombre)).map((h) => h.nombre);
    setPrendidas([...plantilla.herramientas.filter((n) => disponibles.has(n)), ...conservadas]);
  };
  const [cerrados, setCerrados] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(DIAS_DEL_BOT.map((d) => [d, !bot.horario[d]?.length])),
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
          <input type="checkbox" name="activo" defaultChecked={bot.activo} />
          Bot activo
        </label>
      </div>
      <div className={estilos.campo}>
        <label className={estilos.etiqueta} htmlFor="bot-rubro">
          Rubro
        </label>
        <select id="bot-rubro" name="rubro" value={rubro} onChange={(e) => setRubro(e.target.value as RubroDelBot)} className={estilos.entrada}>
          {RUBROS_DEL_BOT.map((r) => (
            <option key={r} value={r}>
              {NOMBRE_DEL_RUBRO[r]}
            </option>
          ))}
        </select>
        <button type="button" onClick={usarPlantilla} disabled={!plantilla} className={estilos.primario}>
          Usar plantilla
        </button>
        <span className={estilos.nota}>Rellena las instrucciones, la información y las herramientas con una propuesta del rubro. No se guarda hasta que toques «Guardar cambios».</span>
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
      <div className={estilos.campo}>
        <label className={estilos.etiqueta} htmlFor="bot-informacion">
          Información del negocio
        </label>
        <textarea
          id="bot-informacion"
          name="informacion"
          rows={10}
          maxLength={MAX_INFORMACION}
          value={informacion}
          onChange={(e) => setInformacion(e.target.value)}
          className={estilos.entrada}
        />
        <span className={estilos.nota}>
          {informacion.length}/{MAX_INFORMACION}
        </span>
      </div>
      <fieldset className={estilos.campo}>
        <legend className={estilos.etiqueta}>Herramientas</legend>
        {bot.herramientas_disponibles.map((h) => {
          const marcada = prendidas.includes(h.nombre);
          return (
            <div key={h.nombre}>
              <label className={estilos.casilla}>
                <input
                  type="checkbox"
                  name={h.disponible ? "herramienta" : undefined}
                  value={h.nombre}
                  checked={marcada}
                  disabled={!h.disponible}
                  onChange={(e) => setPrendidas((p) => (e.target.checked ? [...p, h.nombre] : p.filter((n) => n !== h.nombre)))}
                />
                {h.etiqueta}
              </label>
              {!h.disponible && marcada ? <input type="hidden" name="herramienta" value={h.nombre} /> : null}
              <p className={estilos.nota}>{h.descripcion}</p>
              {h.disponible ? null : <p className={estilos.nota}>Necesita el ERP vinculado</p>}
            </div>
          );
        })}
      </fieldset>
      <fieldset className={estilos.campo}>
        <legend className={estilos.etiqueta}>Horario de atención</legend>
        {DIAS_DEL_BOT.every((d) => cerrados[d]) ? <p className={estilos.nota}>Sin días cargados, el bot considera que siempre hay alguien del equipo.</p> : null}
        {DIAS_DEL_BOT.map((dia) => {
          const rangos = bot.horario[dia]?.length ? bot.horario[dia] : [{ desde: "08:00", hasta: "17:00" }];
          return (
            <div key={dia} className={estilos.casilla}>
              <span>{NOMBRE_DEL_DIA[dia]}</span>
              {rangos.map((rango, i) => (
                <span key={i}>
                  <input type="time" name={`${dia}_desde`} defaultValue={rango.desde} disabled={cerrados[dia]} aria-label={`${NOMBRE_DEL_DIA[dia]}, desde${rangos.length > 1 ? ` (tramo ${i + 1})` : ""}`} className={estilos.entrada} />
                  <input type="time" name={`${dia}_hasta`} defaultValue={rango.hasta} disabled={cerrados[dia]} aria-label={`${NOMBRE_DEL_DIA[dia]}, hasta${rangos.length > 1 ? ` (tramo ${i + 1})` : ""}`} className={estilos.entrada} />
                </span>
              ))}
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

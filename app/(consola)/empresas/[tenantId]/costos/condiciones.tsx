"use client";

import { useActionState, useState, type ReactNode } from "react";
import { BotonEnviar, Campo, Input, Nota } from "@/components/ui";
import { ETIQUETA_FUNCION, FUNCIONES_IA, type CondicionesHolding, type FuncionIa, type OrigenCondiciones } from "@/lib/costos-operador";
import { textoTopeUsd } from "@/lib/costos";
import { formatearFecha, formatearNumero } from "@/lib/formato";
import { guardarCondiciones, type EstadoCondiciones } from "../../../costos-empresas/acciones";
import type { CampoCondiciones } from "../../../costos-empresas/condiciones-cuerpo";

type Valores = {
  origen: OrigenCondiciones;
  control: "REGISTROS" | "LIBRO";
  si_clave_falla: "DERIVAR" | "EXTRA_NOVASIS";
  techo: string;
  cupo: string;
  precio: string;
  moneda: string;
  permite_extra: boolean;
  tope: string;
  funciones: FuncionIa[];
};

const texto = (v: number | null) => (v === null ? "" : String(v));
/** `25.0000` → «25»; `0.1000` → «0,10»: el decimal de la API sin ceros de relleno. */
const decimal = (v: string | null) => (v === null ? "" : textoTopeUsd(v));

function desdeGuardadas(c: CondicionesHolding): Valores {
  const g = c.guardadas;
  return {
    origen: g.origen, control: g.control, si_clave_falla: g.si_clave_falla, techo: decimal(g.techo_inferencia_usd),
    cupo: texto(g.cupo_respuestas), precio: decimal(g.precio_extra), moneda: g.moneda_extra ?? "", permite_extra: g.permite_extra,
    tope: texto(g.tope_extra_holding), funciones: g.funciones,
  };
}

/** Un grupo de opciones con su error pegado: `aria-describedby` apunta al mensaje de ESE campo. */
function Grupo({ id, titulo, error, children, ayuda }: { id: string; titulo: string; error?: string; children: ReactNode; ayuda?: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={error ? `${id}-error` : undefined} aria-invalid={error ? true : undefined}>
      <legend className="mb-1 text-sm font-medium text-ink">{titulo}</legend>
      {children}
      {ayuda ? <p className="text-xs text-muted-foreground">{ayuda}</p> : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-bad-ink">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

function Opcion({ name, valor, actual, alCambiar, children, deshabilitada = false }: { name: string; valor: string; actual: string; alCambiar: (v: string) => void; children: ReactNode; deshabilitada?: boolean }) {
  return (
    <label className={`flex items-start gap-2 text-sm ${deshabilitada ? "text-muted-foreground" : "text-ink"}`}>
      <input type="radio" name={name} value={valor} checked={actual === valor} onChange={() => alCambiar(valor)} disabled={deshabilitada} className="mt-1" />
      <span>{children}</span>
    </label>
  );
}

const planDelErp = (p: NonNullable<NonNullable<CondicionesHolding["erp"]>["plan"]>) =>
  [
    p.contratado ? "Contratado" : "Sin contratar",
    `cupo: ${p.cupo_respuestas === null ? "sin dato" : formatearNumero(p.cupo_respuestas)}`,
    `precio extra: ${p.precio_extra === null ? "sin dato" : `${p.moneda ?? ""} ${p.precio_extra.replace(".", ",")}`.trim()}`,
    `respuestas extra: ${p.permite_extra ? "permitidas" : "no permitidas"}`,
    `tope extra: ${p.tope_extra === null ? "sin tope" : formatearNumero(p.tope_extra)}`,
    `funciones: ${p.funciones === null ? "sin dato" : p.funciones.length === 0 ? "todas" : p.funciones.map((f) => ETIQUETA_FUNCION[f]).join(", ")}`,
  ].join(" · ");

/**
 * Las condiciones de una empresa: de dónde salen (ERP o a mano, con lo que informa el ERP a la vista), cómo se controla el gasto, qué
 * hacer si falla su clave propia y el techo interno de IA (costo para Novasis, en dólares). Los 400 y 409 de la API van junto al campo.
 * Todo es controlado: un error no borra lo escrito.
 */
export function Condiciones({ tenantId, condiciones }: { tenantId: string; condiciones: CondicionesHolding }) {
  const [estado, enviar] = useActionState<EstadoCondiciones, FormData>(guardarCondiciones.bind(null, tenantId), {});
  const [v, setV] = useState(() => desdeGuardadas(condiciones));
  // Tras guardar, la pantalla se vuelve a leer: el formulario sigue las condiciones nuevas SIN remontarse (el aviso de «guardado» se conserva).
  const huella = JSON.stringify(condiciones.guardadas);
  const [vista, setVista] = useState(huella);
  if (vista !== huella) {
    setVista(huella);
    setV(desdeGuardadas(condiciones));
  }
  const set = <K extends keyof Valores>(k: K, valor: Valores[K]) => setV((p) => ({ ...p, [k]: valor }));
  const err = (k: CampoCondiciones) => (estado.campo === k ? estado.error : undefined);
  const manual = v.origen === "MANUAL";
  const { guardadas: g, efectivas: e, erp, libro_habilitado: libro, clave_propia: clave } = condiciones;
  const libroNoDisponible = !libro && g.control !== "LIBRO";

  return (
    <form action={enviar} className="flex max-w-3xl flex-col gap-5">
      {estado.error && !estado.campo ? <Nota tono="bad">{estado.error}</Nota> : null}
      {estado.hecho ? (
        <div role="status" className="rounded-xl bg-ok-soft px-3 py-2.5 text-[13px] text-ok-ink">
          {estado.hecho}
        </div>
      ) : null}

      <p className="text-sm text-muted-foreground">
        Hoy rige: control <b>{e.control === "LIBRO" ? "por el libro de costos" : "solo registros"}</b>, respuestas extra {e.extra_habilitado ? "habilitadas" : "no habilitadas"}
        {e.tope_extra !== null ? `, tope de ${formatearNumero(e.tope_extra)}` : ""}.
      </p>
      {e.erp_desactualizado ? <Nota tono="warn">Lo último que informó el ERP es viejo{g.erp_verificado_en ? ` (${formatearFecha(g.erp_verificado_en)})` : ""}: las condiciones pueden no estar al día.</Nota> : null}

      <Grupo id="cond-origen" titulo="De dónde salen las condiciones del plan" error={err("origen")}>
        <Opcion name="origen" valor="ERP" actual={v.origen} alCambiar={(x) => set("origen", x as OrigenCondiciones)}>
          Las informa el ERP de Novasis
          <span className="block text-xs text-muted-foreground">Cupo, precio de la respuesta extra y funciones se leen del ERP; acá no se cargan a mano.</span>
        </Opcion>
        <Opcion name="origen" valor="MANUAL" actual={v.origen} alCambiar={(x) => set("origen", x as OrigenCondiciones)}>
          Las cargo a mano
          <span className="block text-xs text-muted-foreground">Para empresas sin ERP o con un acuerdo especial.</span>
        </Opcion>
      </Grupo>

      {erp?.plan ? (
        <Nota tono="info">
          <b>Lo que informa hoy el ERP:</b> {planDelErp(erp.plan)}
        </Nota>
      ) : erp ? (
        <Nota tono="warn">{erp.estado === "SIN_ERP" ? "Esta empresa no tiene un ERP vinculado: no hay nada con qué comparar." : "No pudimos leer el plan del ERP ahora. Probá de nuevo en un rato."}</Nota>
      ) : (
        <Nota tono="info">
          <b>Lo que rige hoy, informado por el ERP:</b> cupo {g.cupo_respuestas === null ? "sin dato" : formatearNumero(g.cupo_respuestas)} · precio extra{" "}
          {g.precio_extra === null ? "sin dato" : `${g.moneda_extra ?? ""} ${g.precio_extra.replace(".", ",")}`.trim()} · respuestas extra {g.permite_extra ? "permitidas" : "no permitidas"} · tope extra{" "}
          {g.tope_extra_holding === null ? "sin tope" : formatearNumero(g.tope_extra_holding)} · {g.erp_contratado === false ? "sin suscripción activa" : g.erp_contratado ? "suscripción activa" : "suscripción sin verificar"}.
        </Nota>
      )}

      <div className="grid gap-4 @sm:grid-cols-2">
        <Campo etiqueta="Respuestas incluidas por mes" error={err("cupo_respuestas")} ayuda={manual ? "Vacío es sin dato (no es cero)." : "Con origen ERP lo informa el ERP."}>
          <Input name="cupo_respuestas" type="text" inputMode="numeric" autoComplete="off" value={v.cupo} disabled={!manual} onChange={(x) => set("cupo", x.target.value)} className="font-mono" />
        </Campo>
        <Campo etiqueta="Máximo de respuestas extra (holding)" error={err("tope_extra_holding")} ayuda={manual ? "Vacío es sin tope." : "Con origen ERP lo informa el ERP."}>
          <Input name="tope_extra_holding" type="text" inputMode="numeric" autoComplete="off" value={v.tope} disabled={!manual} onChange={(x) => set("tope", x.target.value)} className="font-mono" />
        </Campo>
        <Campo etiqueta="Precio de cada respuesta extra" error={err("precio_extra")} ayuda={manual ? "Con su moneda. Los dos vacíos es sin dato." : undefined}>
          <Input name="precio_extra" type="text" inputMode="decimal" autoComplete="off" value={v.precio} disabled={!manual} onChange={(x) => set("precio", x.target.value)} className="font-mono" />
        </Campo>
        <Campo etiqueta="Moneda del precio" error={err("moneda_extra")} ayuda={manual ? "Tres letras, por ejemplo PYG." : undefined}>
          <Input name="moneda_extra" type="text" autoComplete="off" maxLength={3} value={v.moneda} disabled={!manual} onChange={(x) => set("moneda", x.target.value.toUpperCase())} className="font-mono uppercase" />
        </Campo>
      </div>
      <Grupo id="cond-extra" titulo="Respuestas extra" error={err("permite_extra")}>
        <label className={`flex items-start gap-2 text-sm ${manual ? "text-ink" : "text-muted-foreground"}`}>
          <input type="checkbox" name="permite_extra" checked={v.permite_extra} disabled={!manual} onChange={(x) => set("permite_extra", x.target.checked)} className="mt-1" />
          <span>Permitir que la empresa use respuestas extra después de agotar las incluidas</span>
        </label>
      </Grupo>
      <Grupo id="cond-funciones" titulo="Funciones de IA incluidas en el plan" error={err("funciones")} ayuda="Sin ninguna marcada, el plan las incluye todas.">
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          {FUNCIONES_IA.map((fn) => (
            <label key={fn} className={`flex items-center gap-2 text-sm ${manual ? "text-ink" : "text-muted-foreground"}`}>
              <input
                type="checkbox"
                name="funciones"
                value={fn}
                checked={v.funciones.includes(fn)}
                disabled={!manual}
                onChange={(x) => set("funciones", x.target.checked ? [...v.funciones, fn] : v.funciones.filter((y) => y !== fn))}
              />
              {ETIQUETA_FUNCION[fn]}
            </label>
          ))}
        </div>
      </Grupo>

      <Grupo
        id="cond-control"
        titulo="Cómo se controla el gasto"
        error={err("control")}
        ayuda={
          clave.guardada
            ? "La empresa tiene una clave propia de IA guardada: con clave propia el control tiene que ser el libro, y no se puede volver a «Solo registros» hasta que la borre."
            : "Con el libro, los cupos y topes se cuentan por quién paga cada gasto. Pasar al libro asienta la apertura del mes en curso."
        }
      >
        <Opcion name="control" valor="REGISTROS" actual={v.control} alCambiar={(x) => set("control", x as Valores["control"])}>
          Solo registros
          <span className="block text-xs text-muted-foreground">Lo de siempre: los topes se miden con los registros existentes.</span>
        </Opcion>
        <Opcion name="control" valor="LIBRO" actual={v.control} alCambiar={(x) => set("control", x as Valores["control"])} deshabilitada={libroNoDisponible}>
          Por el libro de costos
          <span className="block text-xs text-muted-foreground">{libroNoDisponible ? "El libro de costos está apagado en este servidor: no se puede pasar a él todavía." : "Cada gasto queda en el libro con su pagador, y se calculan margen y topes con eso."}</span>
        </Opcion>
      </Grupo>

      <Grupo id="cond-falla" titulo="Si falla la clave propia de IA de la empresa" error={err("si_clave_falla")} ayuda="Una clave sin saldo o rechazada no puede dejar a los clientes sin respuesta sin que lo decidas.">
        <Opcion name="si_clave_falla" valor="DERIVAR" actual={v.si_clave_falla} alCambiar={(x) => set("si_clave_falla", x as Valores["si_clave_falla"])}>
          Pasar la conversación a una persona
          <span className="block text-xs text-muted-foreground">El asistente deja de responder y no se gasta nada de Novasis.</span>
        </Opcion>
        <Opcion name="si_clave_falla" valor="EXTRA_NOVASIS" actual={v.si_clave_falla} alCambiar={(x) => set("si_clave_falla", x as Valores["si_clave_falla"])}>
          Seguir con la IA de Novasis como respuesta extra
          <span className="block text-xs text-muted-foreground">Se le cobra a la empresa como respuesta extra, dentro de sus topes.</span>
        </Opcion>
      </Grupo>

      <Campo
        etiqueta="Techo interno de gasto en IA por mes (US$)"
        error={err("techo_inferencia_usd")}
        ayuda="Es el costo para Novasis, en dólares, y no se le muestra a la empresa. Vacío o 0 es sin techo. Hasta ahora solo se cambiaba por API."
      >
        <Input name="techo_inferencia_usd" type="text" inputMode="decimal" autoComplete="off" value={v.techo} onChange={(x) => set("techo", x.target.value)} className="max-w-48 font-mono" />
      </Campo>

      <div>
        <BotonEnviar enCurso="Guardando…">Guardar condiciones</BotonEnviar>
      </div>
    </form>
  );
}

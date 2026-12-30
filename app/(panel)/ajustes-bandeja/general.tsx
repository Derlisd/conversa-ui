"use client";

import { useState, useTransition } from "react";
import { Button, Card, CardContent, CardHeader, CardTitle, DialogoConfirmar, Etiqueta, Label, Nota, Switch } from "@/components/ui";
import type { ConfigBandeja, EstadoIa, IaDeLaEmpresa } from "@/lib/bandeja/ajustes";
import { CONSECUENCIAS } from "@/lib/bandeja/cambio-de-modo";
import type { EstadoAccion } from "@/lib/formulario";
import { Seleccion } from "../ruteo/campos";
import { cambiarModoAction, guardarAjustesAction } from "./acciones";
import { Aviso, TextoDeError } from "@/componentes/aviso-de-accion";
import { usePersona } from "../persona";

const CAMBIO = {
  CONECTA: {
    boton: "Atender desde Novasis Conecta",
    titulo: "Atender desde Novasis Conecta",
    confirmar: "Pasar a Conecta",
    mensaje: `${CONSECUENCIAS.CONECTA} Avisá a tu equipo antes de cambiar.`,
  },
  CHATWOOT: {
    boton: "Volver a atender en Chatwoot",
    titulo: "Volver a atender en Chatwoot",
    confirmar: "Volver a Chatwoot",
    mensaje: CONSECUENCIAS.CHATWOOT,
  },
} as const;

const EN_LINEA = "En el ruteo está activado «Sólo a personas en línea»: si nadie tiene la bandeja abierta, ninguna conversación se asigna.";

const LA_HABILITA_NOVASIS = "La atención desde Novasis Conecta la habilita Novasis: pedísela a quien te da el servicio.";
const VOLVER_DESPUES = "Para volver a usarla después, la habilita Novasis.";

const SIN_TOPE = "Tu empresa no tiene un límite mensual de IA: el gasto no se frena solo. Pedile a quien te da el servicio que ponga uno.";

const VISIBILIDAD: Record<ConfigBandeja["visibilidad_agente"], string> = {
  PROPIAS: "Solo las suyas, las que atiende el bot y las sin asignar (sin equipo o de sus equipos)",
  EQUIPO: "También las de su equipo",
  TODAS: "Todas",
};

const PERMISOS = [
  ["agente_puede_tomar", "Tomar conversaciones sin asignar", undefined],
  ["agente_puede_reasignar", "Reasignar conversaciones", undefined],
  ["agente_puede_devolver", "Devolver conversaciones al bot", undefined],
  ["resultado_obligatorio", "Exigir un resultado al resolver", "Sin ningún resultado activo se puede cerrar igual."],
] as const;

const AVISO_IA: Partial<Record<EstadoIa, string>> = {
  SIN_TECHO: "Llegaste al tope de IA de este mes: por ahora no se preparan resúmenes ni borradores.",
  FUERA_DEL_PLAN: "Tu plan no incluye el copiloto: no se van a preparar resúmenes ni borradores.",
  CLAVE_RECHAZADA: "El proveedor de IA rechazó la clave: no se preparan resúmenes ni borradores hasta corregirla.",
  NO_CONFIGURADA: "El copiloto todavía no está configurado. Consultá con quien te da el servicio.",
  APAGADA_EN_SERVIDOR: "La IA está apagada para toda la plataforma: no se preparan resúmenes ni borradores. La prende Novasis.",
};

function Tarjeta({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <Card className="gap-4 py-5">
      <CardHeader>
        <CardTitle>
          <h2 className="font-display text-base font-semibold">{titulo}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">{children}</CardContent>
    </Card>
  );
}

function Interruptor({ etiqueta, ayuda, valor, onCambio, disabled }: { etiqueta: string; ayuda?: string; valor: boolean; onCambio(v: boolean): void; disabled?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <span className="flex min-w-0 flex-col gap-0.5 text-sm">
        <span className="font-medium text-ink">{etiqueta}</span>
        {ayuda && <span className="text-xs text-muted-foreground">{ayuda}</span>}
      </span>
      <Switch aria-label={etiqueta} checked={valor} onCheckedChange={onCambio} disabled={disabled} />
    </div>
  );
}

/** Dónde se atiende. Cambiarlo afecta a toda la empresa: siempre con confirmación. */
function Modo({ modo, puedeHabilitar, exigirEnLinea, sinTope }: { modo: ConfigBandeja["modo"]; puedeHabilitar: boolean; exigirEnLinea: boolean; sinTope: boolean }) {
  const persona = usePersona();
  const destino = modo === "CONECTA" ? "CHATWOOT" : "CONECTA";
  const cambio = CAMBIO[destino];
  const [abierto, setAbierto] = useState(false);
  const [aviso, setAviso] = useState<EstadoAccion>({});
  const [enviando, iniciar] = useTransition();
  const enLinea = exigirEnLinea ? EN_LINEA : null;
  const advertencias = destino === "CONECTA" ? [enLinea, sinTope && SIN_TOPE].filter(Boolean) : puedeHabilitar ? [] : [VOLVER_DESPUES];
  return (
    <Tarjeta titulo="Dónde se atiende">
      <p className="flex flex-wrap items-center gap-2 text-sm text-ink">
        Hoy las conversaciones se atienden en <Etiqueta tono="info">{modo === "CONECTA" ? "Novasis Conecta" : "Chatwoot"}</Etiqueta>
      </p>
      {enLinea && modo === "CONECTA" && <Nota tono="warn">{enLinea}</Nota>}
      <Aviso estado={{ hecho: aviso.hecho }} />
      {destino === "CONECTA" && !puedeHabilitar ? (
        <p className="text-sm text-muted-foreground">{LA_HABILITA_NOVASIS}</p>
      ) : (
        <div>
          <Button type="button" variant="outline" onClick={() => { setAviso({}); setAbierto(true); }}>
            {cambio.boton}
          </Button>
        </div>
      )}
      {abierto && (
        <DialogoConfirmar
          abierto
          titulo={cambio.titulo}
          mensaje={
            advertencias.length ? (
              <>
                {cambio.mensaje} <strong className="text-warn-ink">{advertencias.join(" ")}</strong>
              </>
            ) : (
              cambio.mensaje
            )
          }
          textoConfirmar={cambio.confirmar}
          textoEnviando="Cambiando…"
          escribir={destino === "CONECTA" ? { valor: "CONECTA" } : undefined}
          enviando={enviando}
          error={aviso.error && <TextoDeError estado={aviso} />}
          confirmarBloqueado={aviso.recargar}
          onCerrar={() => setAbierto(false)}
          onConfirmar={() =>
            iniciar(async () => {
              const r = await cambiarModoAction(persona, destino);
              setAviso(r);
              if (!r.error) setAbierto(false);
            })
          }
        />
      )}
    </Tarjeta>
  );
}

const CAMPOS = ["visibilidad_agente", "agente_puede_tomar", "agente_puede_reasignar", "agente_puede_devolver", "resultado_obligatorio"] as const;
type Permisos = Pick<ConfigBandeja, (typeof CAMPOS)[number]>;
const permisosDe = (c: ConfigBandeja) => Object.fromEntries(CAMPOS.map((k) => [k, c[k]])) as Permisos;

/**
 * Solo se manda lo que difiere de lo leído, para no revertir lo que cambió otra persona. Al releer, lo que no toqué toma el valor
 * nuevo y lo que estoy cambiando se queda.
 */
function Agentes({ config }: { config: ConfigBandeja }) {
  const persona = usePersona();
  const leido = permisosDe(config);
  const [base, setBase] = useState(leido);
  const [valores, setValores] = useState(leido);
  const [aviso, setAviso] = useState<EstadoAccion>({});
  const [enviando, iniciar] = useTransition();
  if (CAMPOS.some((k) => base[k] !== leido[k])) {
    setBase(leido);
    setValores(Object.fromEntries(CAMPOS.map((k) => [k, valores[k] === base[k] ? leido[k] : valores[k]])) as Permisos);
  }
  const cambios = Object.fromEntries(CAMPOS.filter((k) => valores[k] !== leido[k]).map((k) => [k, valores[k]])) as Partial<Permisos>;
  const hayCambios = Object.keys(cambios).length > 0;
  return (
    <Tarjeta titulo="Qué ven y pueden los agentes">
      <Label variante="opcion" className="flex flex-col items-stretch gap-1.5">
        Conversaciones que ve cada agente
        <Seleccion value={valores.visibilidad_agente} onChange={(e) => setValores({ ...valores, visibilidad_agente: e.target.value as ConfigBandeja["visibilidad_agente"] })}>
          {Object.entries(VISIBILIDAD).map(([valor, texto]) => (
            <option key={valor} value={valor}>
              {texto}
            </option>
          ))}
        </Seleccion>
      </Label>
      {PERMISOS.map(([campo, etiqueta, ayuda]) => (
        <Interruptor key={campo} etiqueta={etiqueta} ayuda={ayuda} valor={valores[campo]} onCambio={(v) => setValores({ ...valores, [campo]: v })} />
      ))}
      <Aviso estado={aviso} />
      <div>
        <Button type="button" disabled={enviando || !hayCambios} onClick={() => iniciar(async () => setAviso(await guardarAjustesAction(persona, cambios)))}>
          {enviando ? "Guardando…" : "Guardar cambios"}
        </Button>
      </div>
    </Tarjeta>
  );
}

function Ia({ activa, ia }: { activa: boolean; ia: IaDeLaEmpresa | null }) {
  const persona = usePersona();
  const [valor, setValor] = useState(activa);
  const [aviso, setAviso] = useState<EstadoAccion>({});
  const [enviando, iniciar] = useTransition();
  const [leida, setLeida] = useState(activa);
  if (leida !== activa) {
    setLeida(activa);
    setValor(activa);
  }
  const nota = ia?.estado && AVISO_IA[ia.estado];
  return (
    <Tarjeta titulo="IA en la bandeja">
      <Interruptor
        etiqueta="Preparar resumen y borrador de respuesta"
        ayuda="Cuenta como uso del copiloto y respeta el tope de IA del mes."
        valor={valor}
        disabled={enviando}
        onCambio={(v) => {
          setValor(v);
          iniciar(async () => {
            const r = await guardarAjustesAction(persona, { ia_activa: v });
            setAviso(r);
            if (r.error) setValor(!v);
          });
        }}
      />
      {nota && <Nota tono="warn">{nota}</Nota>}
      {ia?.sinTope && <Nota tono="warn">{SIN_TOPE}</Nota>}
      <Aviso estado={aviso} />
    </Tarjeta>
  );
}

export function General({ config, estadoIa, exigirEnLinea = false }: { config: ConfigBandeja; estadoIa: IaDeLaEmpresa | null; exigirEnLinea?: boolean }) {
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <Modo modo={config.modo} puedeHabilitar={config.puede_habilitar_conecta !== false} exigirEnLinea={exigirEnLinea} sinTope={estadoIa?.sinTope === true} />
      <Agentes config={config} />
      <Ia activa={config.ia_activa} ia={estadoIa} />
    </div>
  );
}

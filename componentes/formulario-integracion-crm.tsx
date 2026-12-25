"use client";

import { useActionState, useState, useSyncExternalStore, type FormEvent } from "react";
import { Button, Campo, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label, Nota, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Switch, Textarea } from "@/components/ui";
import { TextoDeError } from "@/componentes/aviso-de-accion";
import { conservarLoEscrito } from "@/componentes/conservar-lo-escrito";
import { ETIQUETA_COPILOTO, ETIQUETA_USO_IA, LIMITES, TEXTO_ACTIVAR_EMPRESA, avisoCapacidades, avisosFaltantes, VALIDADORES, usd, validarRangos, type EstadoIntegracionCrm, type IntegracionCrm, type ValidadorModo } from "@/lib/integracion-crm";

const sinSuscripcion = () => () => {};

export type GuardarIntegracionCrm = (previo: EstadoIntegracionCrm, formData: FormData) => Promise<EstadoIntegracionCrm>;

const INTERRUPTORES = [
  { nombre: "resumenes", etiqueta: "Resúmenes", ayuda: "Al terminar una conversación, se guarda un resumen en la ficha del cliente de Novasis." },
  { nombre: "captura_leads", etiqueta: "Captura de leads", ayuda: "Un contacto nuevo que escribe por cualquier canal se registra como lead en el CRM." },
  { nombre: "copiloto", etiqueta: "Copiloto", ayuda: "Sugiere respuestas a tu equipo dentro de Chatwoot, con los datos del cliente." },
  { nombre: "transcripcion", etiqueta: "Transcripción de audios", ayuda: "Las notas de voz se pasan a texto para que el bot y el resumen las lean." },
] as const;

/** Configuración de la integración con el CRM. Sirve al panel (ADMIN guarda, AGENTE sólo mira) y a la consola del operador. */
export function FormularioIntegracionCrm({ datos, guardar, soloLectura = false }: { datos: IntegracionCrm; guardar: GuardarIntegracionCrm; soloLectura?: boolean }) {
  const [estado, accion, enviando] = useActionState<EstadoIntegracionCrm, FormData>(guardar, {});
  const hidratado = useSyncExternalStore(sinSuscripcion, () => true, () => false);
  const [on, setOn] = useState({ resumenes: datos.resumenes, captura_leads: datos.captura_leads, copiloto: datos.copiloto, transcripcion: datos.transcripcion });
  const [validador, setValidador] = useState<ValidadorModo>(datos.validador);
  const [inactividad, setInactividad] = useState(String(datos.inactividad_horas));
  const [retResumen, setRetResumen] = useState(String(datos.retencion_resumen_meses));
  const [retTranscripcion, setRetTranscripcion] = useState(String(datos.retencion_transcripcion_meses));
  const [aviso, setAviso] = useState(datos.aviso_privacidad);
  const [errorLocal, setErrorLocal] = useState<string | null>(null);

  const validarAntesDeEnviar = (e: FormEvent<HTMLFormElement>) => {
    const error = validarRangos({ inactividad_horas: inactividad, retencion_resumen_meses: retResumen, retencion_transcripcion_meses: retTranscripcion, aviso_privacidad: aviso });
    if (error) {
      e.preventDefault();
      setErrorLocal(error);
    }
  };
  const editar = (poner: (v: string) => void) => (e: { target: { value: string } }) => {
    poner(e.target.value);
    setErrorLocal(null);
  };

  const uso = datos.uso_ia;
  const avisoClave = avisoCapacidades(datos);
  const faltantes = avisosFaltantes(datos.faltantes);
  const todoApagado = !datos.resumenes && !datos.captura_leads && !datos.copiloto && !datos.transcripcion;
  const mensaje = errorLocal ?? estado.error ?? null;

  return (
    <form action={accion} {...conservarLoEscrito(estado.recargar)} onSubmit={validarAntesDeEnviar} noValidate className="mt-6 flex flex-col gap-6">
      {mensaje ? <Nota tono="bad">{errorLocal ?? <TextoDeError estado={estado} />}</Nota> : null}
      {estado.guardado && !mensaje ? (
        <div role="status">
          <Nota tono="ok">Cambios guardados.</Nota>
        </div>
      ) : null}
      {soloLectura ? <Nota tono="info">Solo un administrador puede cambiar esta configuración.</Nota> : null}
      {avisoClave ? <Nota tono="warn">{avisoClave}</Nota> : null}
      {faltantes.map((f) => (
        <Nota key={f} tono="warn">
          {f}
        </Nota>
      ))}

      <fieldset disabled={soloLectura} className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Qué hace Novasis Conecta con tu CRM</CardTitle>
            <CardDescription>Cada pieza se prende o se apaga por separado. Funcionan igual con WhatsApp, Messenger e Instagram.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {todoApagado ? <Nota tono="info">{TEXTO_ACTIVAR_EMPRESA}</Nota> : null}
            {INTERRUPTORES.map((i) => (
              <div key={i.nombre} className="flex items-start gap-3">
                {on[i.nombre] ? <input type="hidden" name={i.nombre} value="on" /> : null}
                <Switch id={`crm-${i.nombre}`} className="mt-0.5" checked={on[i.nombre]} onCheckedChange={(v) => setOn((p) => ({ ...p, [i.nombre]: v }))} />
                <div className="min-w-0">
                  <Label variante="opcion" htmlFor={`crm-${i.nombre}`}>
                    {i.etiqueta}
                  </Label>
                  <p className="mt-1 text-xs text-muted-foreground">{i.ayuda}</p>
                </div>
              </div>
            ))}
            <p className="text-xs text-muted-foreground">Copiloto: {ETIQUETA_COPILOTO[datos.copiloto_estado].toLowerCase()}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Validador de números</CardTitle>
            <CardDescription>Revisa que precios, cantidades y totales que dice el bot salgan de datos reales.</CardDescription>
          </CardHeader>
          <CardContent>
            <Campo etiqueta="Validador de números" ayuda={VALIDADORES.find((v) => v.valor === validador)?.ayuda} className="max-w-xs">
              <input type="hidden" name="validador" value={validador} />
              <Select value={validador} onValueChange={(v) => setValidador(v as ValidadorModo)} disabled={soloLectura}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {VALIDADORES.map((v) => (
                    <SelectItem key={v.valor} value={v.valor}>
                      {v.etiqueta}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Campo>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Tiempos y privacidad</CardTitle>
            <CardDescription>Cuándo se resume una conversación y cuánto tiempo se guardan los datos.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <div className="@container"><div className="grid gap-4 @2xl:grid-cols-3">
              <Campo etiqueta="Horas de inactividad" ayuda={`Entre ${LIMITES.inactividad_horas[0]} y ${LIMITES.inactividad_horas[1]}. Sin mensajes por este tiempo, la conversación se resume.`}>
                <Input type="number" inputMode="numeric" name="inactividad_horas" min={LIMITES.inactividad_horas[0]} max={LIMITES.inactividad_horas[1]} step={1} value={inactividad} onChange={editar(setInactividad)} />
              </Campo>
              <Campo etiqueta="Retención de resúmenes (meses)" ayuda={`Entre ${LIMITES.retencion_resumen_meses[0]} y ${LIMITES.retencion_resumen_meses[1]}.`}>
                <Input type="number" inputMode="numeric" name="retencion_resumen_meses" min={LIMITES.retencion_resumen_meses[0]} max={LIMITES.retencion_resumen_meses[1]} step={1} value={retResumen} onChange={editar(setRetResumen)} />
              </Campo>
              <Campo etiqueta="Retención de transcripciones (meses)" ayuda={`Entre ${LIMITES.retencion_transcripcion_meses[0]} y ${LIMITES.retencion_transcripcion_meses[1]}.`}>
                <Input type="number" inputMode="numeric" name="retencion_transcripcion_meses" min={LIMITES.retencion_transcripcion_meses[0]} max={LIMITES.retencion_transcripcion_meses[1]} step={1} value={retTranscripcion} onChange={editar(setRetTranscripcion)} />
              </Campo>
            </div></div>
            <Campo etiqueta="Aviso de privacidad" ayuda={`${aviso.length}/${LIMITES.aviso_privacidad_max}. Se le manda al cliente la primera vez que escribe. Vacío = sin aviso.`}>
              <Textarea name="aviso_privacidad" rows={3} value={aviso} onChange={editar(setAviso)} />
            </Campo>
          </CardContent>
        </Card>
      </fieldset>

      {uso ? (
        <Card>
          <CardHeader>
            <CardTitle>{uso.techo_usd === null ? `IA del mes: ${usd(uso.total_usd)} USD (sin tope)` : `IA del mes: ${usd(uso.total_usd)} de ${usd(uso.techo_usd)} USD`}</CardTitle>
            <CardDescription>Lo que gastaron el bot, los resúmenes, el copiloto y la transcripción desde el {uso.desde.slice(0, 10)}.</CardDescription>
          </CardHeader>
          <CardContent className="@container">
            <dl className="grid gap-x-6 gap-y-1 text-sm @md:grid-cols-2">
              {Object.entries(uso.por_tipo).map(([tipo, costo]) => (
                <div key={tipo} className="flex justify-between gap-4 border-b border-line py-1">
                  <dt className="text-muted-foreground">{ETIQUETA_USO_IA[tipo] ?? tipo}</dt>
                  <dd className="font-mono text-ink">{usd(costo)}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
      ) : null}

      {soloLectura ? null : (
        <div>
          <Button type="submit" disabled={enviando || !hidratado}>
            Guardar cambios
          </Button>
        </div>
      )}
    </form>
  );
}

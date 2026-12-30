"use client";

import Link from "next/link";
import { useActionState, useState, type FormEvent, type ReactNode } from "react";
import { BotonEnviar, Campo, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label, Nota, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Switch, Textarea } from "@/components/ui";
import { TextoDeError } from "@/componentes/aviso-de-accion";
import { conservarLoEscrito } from "@/componentes/conservar-lo-escrito";
import { canalesDelBot, tieneWhatsApp, type CanalDeLaEmpresa } from "@/lib/alcance";
import { ETIQUETA_COPILOTO, ETIQUETA_USO_IA, LIMITES, TEXTO_ACTIVAR_EMPRESA, avisoCapacidades, avisosFaltantes, VALIDADORES, usd, validarRangos, type EstadoIntegracionCrm, type IntegracionCrm, type ValidadorModo } from "@/lib/integracion-crm";


export type GuardarIntegracionCrm = (previo: EstadoIntegracionCrm, formData: FormData) => Promise<EstadoIntegracionCrm>;

const INTERRUPTORES = [
  { nombre: "resumenes", etiqueta: "Resúmenes", ayuda: "Al terminar una conversación, se guarda un resumen. A la ficha del cliente en Novasis solo llegan los de WhatsApp." },
  { nombre: "captura_leads", etiqueta: "Captura de leads", ayuda: "Un contacto nuevo que escribe por WhatsApp se registra como lead en el CRM. Por otros canales no." },
  { nombre: "copiloto", etiqueta: "Copiloto", ayuda: "Sugiere respuestas a tu equipo, solo dentro de Chatwoot." },
  { nombre: "transcripcion", etiqueta: "Transcripción de audios", ayuda: "Las notas de voz de cualquier canal se pasan a texto para que el bot y el resumen las lean." },
] as const;

/** Lo que la pantalla del panel sabe de la empresa además de esta configuración, solo para avisar. `null` = no se sabe. */
export type EmpresaDelCrm = {
  modo: "CHATWOOT" | "CONECTA" | null;
  canales: CanalDeLaEmpresa[] | null;
  bot: { activo: boolean; habilidades?: Record<string, { activa: boolean }> } | null;
};

/** Las habilidades que solo rigen con el validador en «Aplicar». */
const CON_PRECIOS = [
  ["condiciones_comerciales", "Condiciones comerciales"],
  ["cuotas", "Cuotas"],
  ["descuento_especial", "Descuento especial"],
] as const;

/** Qué se le dice sobre el validador, según lo guardado y lo elegido; `null` si no hay nada que avisar. */
function avisoValidador(guardado: ValidadorModo, elegido: ValidadorModo, bot: EmpresaDelCrm["bot"] | undefined): string | null {
  if (elegido === "APLICAR") return null;
  const prendidas = bot?.habilidades ? CON_PRECIOS.filter(([clave]) => bot.habilidades?.[clave]?.activa).map(([, nombre]) => `«${nombre}»`) : null;
  if (prendidas?.length === 0) return null;
  const cuales = (prendidas ?? CON_PRECIOS.map(([, nombre]) => `«${nombre}»`)).join(", ");
  if (guardado === "APLICAR") return `Si guardás así, el bot deja de usar ${cuales}. Para que sigan, dejalo en «Aplicar».`;
  return prendidas ? `Hoy el bot no usa ${cuales}. Para que rijan, poné el validador en «Aplicar».` : null;
}

/** Por qué el aviso de privacidad hoy no saldría; `null` si sale o no se sabe. */
function avisoPrivacidad(empresa: EmpresaDelCrm | undefined): ReactNode {
  if (empresa?.bot && !empresa.bot.activo) {
    return <>Hoy no sale: el bot está apagado. Prendelo en <Link href="/bot" className="font-medium underline">Bot</Link>.</>;
  }
  if (empresa?.canales && canalesDelBot(empresa.canales).length === 0) {
    return <>Hoy no sale: no tenés un canal donde responda el bot. Conectá WhatsApp (API de Meta), Instagram o Messenger en <Link href="/canales" className="font-medium underline">Canales</Link>.</>;
  }
  return null;
}

/** Configuración de la integración con el CRM. Sirve al panel (ADMIN guarda, AGENTE sólo mira) y a la consola del operador. */
export function FormularioIntegracionCrm({ datos, guardar, soloLectura = false, empresa }: { datos: IntegracionCrm; guardar: GuardarIntegracionCrm; soloLectura?: boolean; empresa?: EmpresaDelCrm }) {
  const [estado, accion, enviando] = useActionState<EstadoIntegracionCrm, FormData>(guardar, {});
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
  const sinWhatsApp = !!empresa?.canales && !tieneWhatsApp(empresa.canales);
  const conectar = <Link href="/canales" className="font-medium underline">Canales</Link>;
  const avisos: Partial<Record<(typeof INTERRUPTORES)[number]["nombre"], ReactNode>> = {
    resumenes: sinWhatsApp ? <>Hoy ningún resumen llega a Novasis: no tenés WhatsApp conectado. Conectalo en {conectar}.</> : null,
    captura_leads: sinWhatsApp ? <>Hoy no registra a nadie: no tenés WhatsApp conectado. Conectalo en {conectar}.</> : null,
    copiloto:
      empresa?.modo === "CONECTA" ? (
        <>Hoy no tiene efecto: atendés en la bandeja de Novasis Conecta. El borrador de respuesta se prende en <Link href="/ajustes-bandeja" className="font-medium underline">Ajustes de la bandeja</Link>.</>
      ) : null,
  };
  const delValidador = avisoValidador(datos.validador, validador, empresa?.bot);
  const delAviso = aviso.trim() ? avisoPrivacidad(empresa) : null;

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
            <CardDescription>Cada pieza se prende o se apaga por separado. Abajo de cada una dice en qué canales funciona.</CardDescription>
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
                  <p className="mt-1 text-xs text-muted-foreground">
                    {i.ayuda}
                    {i.nombre === "copiloto" && empresa ? (
                      <> Con la bandeja de Novasis Conecta, el borrador de respuesta se maneja en <Link href="/ajustes-bandeja" className="underline">Ajustes de la bandeja</Link>.</>
                    ) : i.nombre === "copiloto" ? (
                      <> Con la bandeja de Novasis Conecta, el borrador de respuesta se maneja en los ajustes de la bandeja.</>
                    ) : null}
                  </p>
                  {on[i.nombre] && avisos[i.nombre] ? (
                    <div className="mt-2">
                      <Nota tono="warn">{avisos[i.nombre]}</Nota>
                    </div>
                  ) : null}
                </div>
              </div>
            ))}
            <p className="text-xs text-muted-foreground">Copiloto: {ETIQUETA_COPILOTO[datos.copiloto_estado].toLowerCase()}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Validador de números</CardTitle>
            <CardDescription>Revisa que precios, cantidades y totales que dice el bot salgan de datos reales, en todos los canales.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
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
            {delValidador ? <Nota tono="warn">{delValidador}</Nota> : null}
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
              <Campo etiqueta="Retención de resúmenes (meses)" ayuda={`Entre ${LIMITES.retencion_resumen_meses[0]} y ${LIMITES.retencion_resumen_meses[1]}. El cambio rige para los resúmenes nuevos. Las notas de tu equipo usan siempre el valor actual.`}>
                <Input type="number" inputMode="numeric" name="retencion_resumen_meses" min={LIMITES.retencion_resumen_meses[0]} max={LIMITES.retencion_resumen_meses[1]} step={1} value={retResumen} onChange={editar(setRetResumen)} />
              </Campo>
              <Campo etiqueta="Retención de transcripciones (meses)" ayuda={`Entre ${LIMITES.retencion_transcripcion_meses[0]} y ${LIMITES.retencion_transcripcion_meses[1]}. Vale también para fotos y notas automáticas. En audios y fotos, rige para lo nuevo; en notas, siempre el valor actual.`}>
                <Input type="number" inputMode="numeric" name="retencion_transcripcion_meses" min={LIMITES.retencion_transcripcion_meses[0]} max={LIMITES.retencion_transcripcion_meses[1]} step={1} value={retTranscripcion} onChange={editar(setRetTranscripcion)} />
              </Campo>
            </div></div>
            <Campo etiqueta="Aviso de privacidad" ayuda={`${aviso.length}/${LIMITES.aviso_privacidad_max}. Sale en la primera respuesta automática a un contacto nuevo, también si es una derivación. Con el bot apagado, o si contesta antes una persona, no sale. Vacío = sin aviso.`}>
              <Textarea name="aviso_privacidad" rows={3} value={aviso} onChange={editar(setAviso)} />
            </Campo>
            {delAviso ? <Nota tono="warn">{delAviso}</Nota> : null}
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
          <BotonEnviar disabled={enviando}>
            Guardar cambios
          </BotonEnviar>
        </div>
      )}
    </form>
  );
}

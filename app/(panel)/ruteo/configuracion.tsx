"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition, type ReactNode } from "react";
import { BotonEnviar, Button, Campo, Card, CardContent, CardHeader, CardTitle, DialogoConfirmar, Etiqueta, Input, Nota } from "@/components/ui";
import { TextoDeError } from "@/componentes/aviso-de-accion";
import { conservarLoEscrito } from "@/componentes/conservar-lo-escrito";
import type { EstadoAccion } from "@/lib/formulario";
import { diaEnParaguay } from "@/lib/ruteo-fechas";
import { ejemplosDeTraspaso, textoRequisito, type ConfigRuteo, type EstadoRuteo } from "@/lib/ruteo-tipos";
import { Casilla, Seleccion } from "./campos";

type Accion = () => Promise<EstadoAccion>;
type Guardar = (previo: EstadoAccion, formData: FormData) => Promise<EstadoAccion>;

/** Estado del aviso de Chatwoot (webhook de cuenta): sin registrar, registrado sin verificar, o verificado. */
export function EstadoDelAviso({ webhook }: { webhook: EstadoRuteo["webhook"] }) {
  const router = useRouter();
  const [refrescando, refrescar] = useTransition();
  if (webhook.verificado) {
    return (
      <p className="flex items-center gap-2 text-sm">
        <Etiqueta tono="ok">Verificado</Etiqueta>
        <span className="text-muted-foreground">Chatwoot ya nos avisó de un cambio: el ruteo se entera de lo que hacen las personas.</span>
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2 text-sm">
      <p className="flex items-center gap-2">
        <Etiqueta tono="warn">{webhook.registrado ? "Registrado, sin verificar" : "Sin registrar"}</Etiqueta>
      </p>
      <Nota tono="info">
        {webhook.registrado
          ? "Para verificarlo, abrí Chatwoot y mové una conversación: asignala a otra persona o cambiale el estado. Cuando llegue el primer aviso, esto pasa a «Verificado»."
          : "El aviso de Chatwoot se registra solo al activar el ruteo. Después, para verificarlo, mové una conversación en Chatwoot (por ejemplo, asignala a otra persona)."}
      </Nota>
      <div>
        <Button type="button" variant="outline" size="sm" disabled={refrescando} onClick={() => refrescar(() => router.refresh())}>
          {refrescando ? "Revisando…" : "Revisar de nuevo"}
        </Button>
      </div>
    </div>
  );
}

function Interruptor({ activo, activar, desactivar, deshabilitado, bandejaPropia }: { activo: boolean; activar: Accion; desactivar: Accion; deshabilitado: boolean; bandejaPropia: boolean }) {
  const [resultado, setResultado] = useState<EstadoAccion>({});
  const [enviando, iniciar] = useTransition();
  const [pidiendo, setPidiendo] = useState(false);
  const ir = () =>
    iniciar(async () => {
      setResultado(await (activo ? desactivar() : activar()));
      setPidiendo(false);
    });
  return (
    <div className="flex flex-col gap-2">
      {resultado.error ? <Nota tono="bad"><TextoDeError estado={resultado} /></Nota> : null}
      {resultado.hecho ? (
        <div role="status">
          <Nota tono="ok">{resultado.hecho}</Nota>
        </div>
      ) : null}
      <div>
        <Button type="button" variant={activo ? "outline" : "default"} disabled={enviando || (!activo && deshabilitado)} onClick={() => setPidiendo(true)}>
          {enviando ? (activo ? "Desactivando…" : "Activando…") : activo ? "Desactivar el ruteo" : "Activar el ruteo"}
        </Button>
      </div>
      <DialogoConfirmar
        abierto={pidiendo}
        titulo={activo ? "Desactivar el ruteo" : "Activar el ruteo"}
        mensaje={activo ? "Las conversaciones derivadas dejan de repartirse por vendedor, equipo o área y vuelven a llegar como antes, para todos los clientes." : `Desde ahora, cada conversación que el bot derive se asigna según esta configuración.${bandejaPropia ? "" : " Se registra el aviso de Chatwoot si falta."}`}
        textoConfirmar={activo ? "Desactivar" : "Activar"}
        textoEnviando={activo ? "Desactivando…" : "Activando…"}
        destructivo={activo}
        enviando={enviando}
        onCerrar={() => setPidiendo(false)}
        onConfirmar={ir}
      />
    </div>
  );
}

const aFecha = diaEnParaguay;

/** Una casilla que, marcada, muestra por qué hoy no tiene efecto (`aviso`, o `null` si lo tiene). */
function CasillaConAviso({ aviso, ...casilla }: { nombre: string; etiqueta: string; ayuda: string; defecto: boolean; aviso: ReactNode }) {
  const [marcada, setMarcada] = useState(casilla.defecto);
  return (
    <div className="flex flex-col gap-2">
      <Casilla {...casilla} onCambio={setMarcada} />
      {marcada && aviso ? <Nota tono="warn">{aviso}</Nota> : null}
    </div>
  );
}

/** Con esto marcado y nadie conectado, las conversaciones se quedan sin asignar: se dice en el momento de marcarlo. */
function SoloEnLinea({ defecto }: { defecto: boolean }) {
  const [marcado, setMarcado] = useState(defecto);
  return (
    <div className="flex flex-col gap-2">
      <Casilla nombre="exigir_en_linea" defecto={defecto} onCambio={setMarcado} etiqueta="Sólo a personas en línea" ayuda="No asigna a quien no tiene la bandeja abierta (la de Conecta o Chatwoot, según dónde atiendan)." />
      {marcado && <Nota tono="warn">Ojo: si nadie tiene la bandeja abierta, ninguna conversación se asigna hasta que alguien entre.</Nota>}
    </div>
  );
}

export function FormularioConfig({
  config,
  estado,
  equipos,
  guardar,
  activar,
  desactivar,
  sinMiembros = false,
  sinNombreVisible = false,
}: {
  config: ConfigRuteo;
  estado: EstadoRuteo;
  equipos: { id: string; nombre: string }[];
  guardar: Guardar;
  activar: Accion;
  desactivar: Accion;
  /** Ningún equipo activo tiene miembros. */
  sinMiembros?: boolean;
  /** Nadie tiene «Mostrar su nombre al cliente». */
  sinNombreVisible?: boolean;
}) {
  const [resultado, accion] = useActionState<EstadoAccion, FormData>(guardar, {});
  const [nombrar, setNombrar] = useState(config.nombrar_al_agente);
  const faltan = estado.requisitos.faltan;
  return (
    <div className="flex flex-col gap-5">
      <Card className="gap-3 py-5">
        <CardHeader>
          <CardTitle>
            <h2 className="font-display text-base font-semibold">Estado</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="flex items-center gap-2 text-sm">
            <Etiqueta tono={estado.activo ? "ok" : "neutro"}>{estado.activo ? "Activo" : "Apagado"}</Etiqueta>
            <span className="text-muted-foreground">{estado.activo ? "Las conversaciones derivadas se reparten según esta configuración." : "Las conversaciones derivadas llegan como antes, sin repartir."}</span>
          </p>
          {!estado.habilitado_servidor ? <Nota tono="warn">El ruteo todavía no está habilitado en este servidor. Pedile al soporte de Novasis Conecta que lo habilite.</Nota> : null}
          {!estado.activo && faltan.length > 0 ? (
            <Nota tono="warn">
              Para activarlo todavía falta:
              <ul>
                {faltan.map((f) => (
                  <li key={f}>{textoRequisito(f)}</li>
                ))}
              </ul>
            </Nota>
          ) : null}
          {estado.bandeja_propia ? null : (
            <div>
              <h3 className="mb-1.5 text-sm font-semibold text-ink">Aviso de Chatwoot</h3>
              <EstadoDelAviso webhook={estado.webhook} />
            </div>
          )}
          <Interruptor activo={estado.activo} activar={activar} desactivar={desactivar} deshabilitado={!estado.habilitado_servidor} bandejaPropia={estado.bandeja_propia === true} />
        </CardContent>
      </Card>

      <form action={accion} {...conservarLoEscrito(resultado.recargar)} className="flex flex-col gap-5">
        {resultado.error ? <Nota tono="bad"><TextoDeError estado={resultado} /></Nota> : null}
        {resultado.hecho ? (
          <div role="status">
            <Nota tono="ok">{resultado.hecho}</Nota>
          </div>
        ) : null}
        <Card className="gap-4 py-5">
          <CardHeader>
            <CardTitle>
              <h2 className="font-display text-base font-semibold">A quién llega cada conversación</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Casilla nombre="duenio_erp" defecto={config.duenio_erp} etiqueta="Al vendedor dueño del cliente" ayuda="El vendedor que el cliente tiene en Novasis. Si la apagás, solo se deja de mirar ese dato: quien ya lo atendió y el vendedor del enlace siguen contando." />
            <CasillaConAviso
              nombre="por_equipo"
              defecto={config.por_equipo}
              etiqueta="Al equipo del área"
              ayuda="Si el bot detecta de qué se trata (ventas, cobranzas, soporte…), la conversación va al equipo de esa área."
              aviso={sinMiembros ? <>Hoy no tiene efecto: ningún equipo tiene miembros. Cargalos en <Link href="/ruteo/equipos" className="font-medium underline">Equipos</Link>.</> : null}
            />
            <CasillaConAviso
              nombre="por_nombre"
              defecto={config.por_nombre}
              etiqueta="A la persona que el cliente nombra"
              ayuda="Si el cliente dice «quiero hablar con Juan», el bot lo pasa con Juan. Solo con quienes tienen «Mostrar su nombre al cliente»."
              aviso={sinNombreVisible ? <>Hoy no tiene efecto: nadie tiene «Mostrar su nombre al cliente». Prendelo en <Link href="/mi-empresa/atencion" className="font-medium underline">Mi atención</Link>, persona por persona.</> : null}
            />
            <Campo etiqueta="Equipo por defecto" ayuda="A donde van las conversaciones que no tienen dueño ni área reconocida.">
              <Seleccion name="equipo_defecto_id" defaultValue={config.equipo_defecto_id ?? ""}>
                <option value="">Ninguno (quedan sin asignar)</option>
                {equipos.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nombre}
                  </option>
                ))}
              </Seleccion>
            </Campo>
            <Campo etiqueta="Recordar al cliente (días)" ayuda="Si un cliente ya fue atendido por alguien, vuelve con esa persona durante estos días (1 a 365).">
              <Input name="memoria_dias" type="number" inputMode="numeric" min={1} max={365} defaultValue={config.memoria_dias} />
            </Campo>
            <Campo etiqueta="Si el vendedor no está" ayuda="Ausente por vacaciones, fuera de horario o sin conexión.">
              <Seleccion name="politica_ausencia" defaultValue={config.politica_ausencia}>
                <option value="ESPERAR">Esperar a que vuelva (el cliente recibe el aviso)</option>
                <option value="RESPALDO">Pasar a su respaldo</option>
              </Seleccion>
            </Campo>
            <SoloEnLinea defecto={config.exigir_en_linea} />
            <Campo etiqueta="Tope de conversaciones abiertas por persona" ayuda="Vacío = sin tope (1 a 200). Vale al repartir en un equipo o pasar a un respaldo. El vendedor dueño del cliente no tiene tope.">
              <Input name="tope_abiertas_por_persona" type="number" inputMode="numeric" min={1} max={200} defaultValue={config.tope_abiertas_por_persona ?? ""} />
            </Campo>
          </CardContent>
        </Card>

        <Card className="gap-4 py-5">
          <CardHeader>
            <CardTitle>
              <h2 className="font-display text-base font-semibold">Qué se le dice al cliente</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" name="nombrar_al_agente" checked={nombrar} onChange={(e) => setNombrar(e.target.checked)} className="mt-1 size-4 accent-[var(--primary)]" />
              <span className="flex flex-col gap-0.5">
                <span className="font-medium text-ink">Decirle con quién habla</span>
                <span className="text-xs text-muted-foreground">Usa el nombre que la persona eligió mostrar (o su primer nombre). Solo nombra a quienes tienen «Mostrar su nombre al cliente»; del resto dice el equipo o un texto general.</span>
              </span>
            </label>
            {nombrar && sinNombreVisible ? <Nota tono="warn">Hoy no nombra a ninguna persona: nadie eligió mostrar su nombre. Se prende en <Link href="/mi-empresa/atencion" className="font-medium underline">Mi atención</Link>, persona por persona.</Nota> : null}
            <div className="rounded-xl border border-line bg-muted/40 p-3 text-sm">
              <p className="mb-2 text-xs font-medium text-muted-foreground">{nombrar ? "Así lo va a leer el cliente:" : "Con la opción apagada el cliente recibe un aviso general. Con ella prendida, recibiría:"}</p>
              <ul className="flex flex-col gap-1.5">
                {ejemplosDeTraspaso().map((e) => (
                  <li key={e.titulo}>
                    <span className="text-xs text-muted-foreground">{e.titulo}: </span>
                    <span className={nombrar ? "text-ink" : "text-muted-foreground"}>«{e.texto}»</span>
                  </li>
                ))}
              </ul>
            </div>
          </CardContent>
        </Card>

        <Card className="gap-4 py-5">
          <CardHeader>
            <CardTitle>
              <h2 className="font-display text-base font-semibold">Plazo de primera respuesta</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Campo etiqueta="Plazo (minutos)" ayuda="Cuánto puede esperar un cliente a que le contesten (2 a 240). Vacío = no se controla. No corre en las conversaciones que asigna una persona a mano.">
              <Input name="sla_minutos" type="number" inputMode="numeric" min={2} max={240} defaultValue={config.sla_minutos ?? ""} />
            </Campo>
            <Campo etiqueta="Si se vence el plazo">
              <Seleccion name="sla_accion" defaultValue={config.sla_accion}>
                <option value="AVISAR">Sólo avisar</option>
                <option value="AVISAR_Y_REASIGNAR">Avisar y, si sigue sin respuesta, reasignar</option>
                <option value="REASIGNAR">Reasignar directamente</option>
              </Seleccion>
            </Campo>
          </CardContent>
        </Card>

        <Card className="gap-4 py-5">
          <CardHeader>
            <CardTitle>
              <h2 className="font-display text-base font-semibold">Pasaje desde los números viejos</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Campo etiqueta="Fin de la transición" ayuda="Hasta cuándo se acepta el código de migración en el primer mensaje del cliente. Vacío = 30 días desde que llegue el primer cliente con un código. Después, el código ya no asigna.">
              <Input name="transicion_hasta" type="date" defaultValue={aFecha(config.transicion_hasta)} />
            </Campo>
          </CardContent>
        </Card>
        <div>
          <BotonEnviar enCurso="Guardando…">Guardar</BotonEnviar>
        </div>
      </form>
    </div>
  );
}

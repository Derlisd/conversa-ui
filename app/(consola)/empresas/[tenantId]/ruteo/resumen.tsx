import { Card, CardContent, CardHeader, CardTitle, Nota } from "@/components/ui";
import { TEXTO_REQUISITO, type RuteoDeEmpresa } from "@/lib/ruteo-tipos";

const si = (v: boolean) => (v ? "Sí" : "No");
const hora = (iso: string | null) => (iso ? new Date(iso).toLocaleString("es-PY", { timeZone: "America/Asuncion", dateStyle: "short", timeStyle: "short" }) : "Nunca");

function Fila({ nombre, valor }: { nombre: string; valor: string | number }) {
  return (
    <div className="flex justify-between gap-4 border-b border-line py-1.5 text-sm last:border-0">
      <dt className="text-muted-foreground">{nombre}</dt>
      <dd className="font-medium tabular-nums text-ink">{valor}</dd>
    </div>
  );
}

function Bloque({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <Card className="gap-3 py-5">
      <CardHeader>
        <CardTitle>
          <h2 className="font-display text-base font-semibold">{titulo}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <dl>{children}</dl>
      </CardContent>
    </Card>
  );
}

/** Estado, reglas y salud del ruteo de una empresa, más las alertas de ahora. Solo lectura. */
export function ResumenRuteo({ ruteo }: { ruteo: RuteoDeEmpresa }) {
  const { config, requisitos, webhook, salud, alertas, contadores_hoy: hoy } = ruteo;
  const decisiones = Object.values(hoy.decisiones_por_paso).reduce((s, n) => s + n, 0);
  return (
    <div className="flex flex-col gap-4">
      <Nota tono={config.activo ? "ok" : "info"}>
        {config.activo ? "La derivación a vendedores está activa." : "La derivación a vendedores está apagada: las conversaciones se derivan sin asignar a nadie."} Acá solo se mira: la empresa la configura desde su panel.
      </Nota>
      {alertas.length > 0 ? (
        <Nota tono="bad">
          <p className="font-medium">Alertas de ahora</p>
          <ul>
            {alertas.map((a) => (
              <li key={a.codigo}>{a.mensaje}</li>
            ))}
          </ul>
        </Nota>
      ) : config.activo ? (
        <p className="text-sm text-muted-foreground">Sin alertas por ahora.</p>
      ) : null}
      {!requisitos.ok ? (
        <Nota tono="warn">
          <p className="font-medium">Para poder activarla falta:</p>
          <ul>
            {requisitos.faltan.map((f) => (
              <li key={f}>{TEXTO_REQUISITO[f] ?? f}</li>
            ))}
          </ul>
        </Nota>
      ) : null}
      <div className="grid gap-4 md:grid-cols-2">
        <Bloque titulo="Estado">
          <Fila nombre="Activa" valor={si(config.activo)} />
          <Fila nombre="Requisitos completos" valor={si(requisitos.ok)} />
          <Fila nombre="Aviso de cambios de Chatwoot registrado" valor={si(webhook.registrado)} />
          <Fila nombre="Aviso de cambios verificado" valor={si(webhook.verificado)} />
          <Fila nombre="Último aviso recibido" valor={hora(salud.webhook.ultimo_aviso_en)} />
        </Bloque>
        <Bloque titulo="Reglas">
          <Fila nombre="Vendedor del sistema de gestión" valor={si(config.duenio_erp)} />
          <Fila nombre="Por equipo" valor={si(config.por_equipo)} />
          <Fila nombre="Por nombre («quiero hablar con Juan»)" valor={si(config.por_nombre)} />
          <Fila nombre="Nombrar a la persona al cliente" valor={si(config.nombrar_al_agente)} />
          <Fila nombre="Exigir que esté en línea" valor={si(config.exigir_en_linea)} />
          <Fila nombre="Memoria (días)" valor={config.memoria_dias} />
          <Fila nombre="Si la persona está ausente" valor={config.politica_ausencia === "RESPALDO" ? "Pasa al respaldo" : "Espera"} />
          <Fila nombre="Tiempo máximo sin responder (min)" valor={config.sla_minutos ?? "Sin límite"} />
          <Fila nombre="Tope de abiertas por persona" valor={config.tope_abiertas_por_persona ?? "Sin tope"} />
          <Fila nombre="En transición hasta" valor={config.transicion_hasta ? hora(config.transicion_hasta) : "No"} />
        </Bloque>
        <Bloque titulo="Salud">
          <Fila nombre="Vendedores sin persona" valor={salud.vendedores_sin_persona ?? "No informa"} />
          <Fila nombre="Personas sin acceso a Chatwoot" valor={salud.personas_sin_chatwoot} />
          <Fila nombre="Equipos vacíos" valor={salud.equipos_vacios.length} />
          <Fila nombre="Conversaciones sin asignar" valor={salud.sin_asignar} />
          <Fila nombre="Clientes con vendedor sin vincular" valor={salud.cartera_huerfana} />
          <Fila nombre="Fallos al asignar (24 h)" valor={salud.fallos_aplicar_24h} />
        </Bloque>
        <Bloque titulo="Hoy">
          <Fila nombre="Decisiones de reparto" valor={decisiones} />
          <Fila nombre="Fallos al asignar" valor={hoy.fallos_aplicar} />
          <Fila nombre="Avisos por demora" valor={hoy.sla_avisos} />
          <Fila nombre="Reasignadas por demora" valor={hoy.sla_reasignaciones} />
          <Fila nombre="Respondidas por otra persona" valor={hoy.respuestas_ajenas} />
          <Fila nombre="Dueño que llegó tarde" valor={hoy.duenio_tardio} />
        </Bloque>
      </div>
    </div>
  );
}

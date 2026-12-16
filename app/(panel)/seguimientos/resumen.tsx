import { Etiqueta, MetricStrip, Nota, type Metrica } from "@/components/ui";
import { textoImporte } from "@/componentes/importe";
import { formatearNumero } from "@/lib/formato";
import { mesesElegibles, nombreDeMes } from "@/lib/costos";
import { EXPLICA_CALIDAD, NOMBRE_CALIDAD, nombreDeEstadoPlantilla, nombreDePlantilla, tonoDeEstadoPlantilla, type ConfigSeguimiento, type ResumenSeguimiento } from "@/lib/seguimiento";
import { Seccion } from "../costos/seccion";

/** Elegir el mes de las cifras: un formulario GET (anda sin JavaScript). */
export function SelectorDeMesSeguimiento({ mes, actual }: { mes: string; actual: string }) {
  const meses = mesesElegibles(actual);
  if (!meses.includes(mes)) meses.push(mes);
  return (
    <form method="get" action="/seguimientos" className="flex items-end gap-2">
      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
        Mes
        <select name="mes" defaultValue={mes} className="h-10 rounded-lg border border-line bg-surface px-2 text-sm text-ink">
          {meses.map((m) => (
            <option key={m} value={m}>
              {nombreDeMes(m)}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className="h-10 rounded-lg border border-line px-3 text-sm font-medium text-ink hover:border-primary/60">
        Ver
      </button>
    </form>
  );
}

/** La franja de cifras del mes: de los recordatorios creados en el mes, qué pasó con ellos. */
export function FranjaDelMes({ r, mes }: { r: ResumenSeguimiento; mes: string }) {
  const metricas: Metrica[] = [
    { etiqueta: "Programados", valor: formatearNumero(r.programados), ayuda: `Recordatorios creados en ${nombreDeMes(mes)}.` },
    { etiqueta: "Enviados", valor: formatearNumero(r.enviados), ayuda: "Los que llegaron a salir al menos una vez." },
    { etiqueta: "Respondieron", valor: formatearNumero(r.respondieron), tono: r.respondieron > 0 ? "ok" : undefined, ayuda: "Clientes que contestaron después de recibir un recordatorio." },
    { etiqueta: "Compraron", valor: formatearNumero(r.compraron), tono: r.compraron > 0 ? "ok" : undefined, ayuda: "Compras con el recordatorio programado o dentro de las 72 horas siguientes a uno enviado." },
    { etiqueta: "Bajas", valor: formatearNumero(r.bajas), tono: r.bajas > 0 ? "warn" : undefined, ayuda: "Clientes que pidieron no recibir más mensajes." },
    { etiqueta: "No enviados", valor: formatearNumero(r.sin_via), ayuda: "Sin permiso del cliente y fuera de las 24 horas, o fuera de horario." },
  ];
  return (
    <section aria-label={`Cifras de ${nombreDeMes(mes)}`} className="flex flex-col gap-2">
      <MetricStrip metricas={metricas} densa />
    </section>
  );
}

const TONO_CALIDAD = { GREEN: "ok", YELLOW: "warn", RED: "bad" } as const;

/** Estado de plantillas y calidad de cada canal de Meta, con el aviso de lo que cobra Meta fuera de las 24 horas. */
export function CanalesYPlantillas({ config }: { config: ConfigSeguimiento }) {
  const costo = config.costo_plantilla === null ? "Sin dato" : `≈ ${textoImporte(config.costo_plantilla)}`;
  return (
    <Seccion id="canales" titulo="Canales y plantillas" ayuda="Dentro de las 24 horas desde el último mensaje del cliente, el recordatorio es un mensaje común y no tiene costo. Fuera de ese plazo hace falta una plantilla aprobada por Meta y el permiso del cliente.">
      <Nota tono="info">Fuera de las 24 h cada recordatorio es un mensaje de marketing que te cobra Meta ({costo}).</Nota>
      {config.canales.length === 0 ? (
        <p className="text-sm text-muted-foreground">No tenés canales de WhatsApp con Meta conectados. Los recordatorios salen solo dentro de las 24 horas.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {config.canales.map((c) => (
            <li key={c.canal_id} className="flex flex-col gap-2 rounded-xl border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-ink">{c.nombre}</span>
                {c.calidad ? <Etiqueta tono={TONO_CALIDAD[c.calidad]}>Calidad del número: {NOMBRE_CALIDAD[c.calidad]}</Etiqueta> : <Etiqueta tono="neutro">Calidad del número: sin dato</Etiqueta>}
              </div>
              {c.calidad ? <p className="text-xs text-muted-foreground">{EXPLICA_CALIDAD[c.calidad]}</p> : null}
              {c.plantillas.length === 0 ? (
                <p className="text-xs text-muted-foreground">Todavía no hay plantillas de marketing en este canal.</p>
              ) : (
                <ul className="flex flex-wrap gap-2">
                  {c.plantillas.map((p) => (
                    <li key={p.clave} className="flex items-center gap-2 text-xs text-ink">
                      <span>Plantilla «{nombreDePlantilla(p.clave)}»</span>
                      <Etiqueta tono={tonoDeEstadoPlantilla(p.estado)}>{nombreDeEstadoPlantilla(p.estado)}</Etiqueta>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </Seccion>
  );
}

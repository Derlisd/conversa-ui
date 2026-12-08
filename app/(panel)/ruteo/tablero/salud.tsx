import Link from "next/link";
import { Nota } from "@/components/ui";
import type { Salud } from "@/lib/ruteo-tipos";
import { urlTablero, type ConsultaTablero } from "./consulta";

const ORDEN_ALERTA = ["SIN_ASIGNAR_ESPERANDO", "FALLOS_APLICAR", "SIN_AVISOS_CUENTA", "SIN_ASIGNAR_ALTO"];

/**
 * Las alertas del ruteo (sólo ADMIN). `SIN_ASIGNAR_ESPERANDO` va primera y destacada: el plazo de primera respuesta NO vigila a las
 * conversaciones sin asignar, esta alerta es lo único que las mira.
 */
export function SaludDelTablero({ salud, consulta }: { salud: Salud; consulta: ConsultaTablero }) {
  const alertas = [...salud.alertas].sort((a, b) => ORDEN_ALERTA.indexOf(a.codigo) - ORDEN_ALERTA.indexOf(b.codigo));
  const esperando = alertas.find((a) => a.codigo === "SIN_ASIGNAR_ESPERANDO");
  const otras = alertas.filter((a) => a !== esperando);
  const avisos: string[] = [];
  if (salud.vendedores_sin_persona) avisos.push(`${salud.vendedores_sin_persona} ${salud.vendedores_sin_persona === 1 ? "vendedor sin persona vinculada" : "vendedores sin persona vinculada"}`);
  if (salud.personas_sin_chatwoot) avisos.push(`${salud.personas_sin_chatwoot} ${salud.personas_sin_chatwoot === 1 ? "persona sin acceso a la bandeja" : "personas sin acceso a la bandeja"}`);
  if (salud.equipos_vacios.length) avisos.push(`Equipos sin miembros: ${salud.equipos_vacios.map((e) => e.nombre).join(", ")}`);
  if (salud.cartera_huerfana) avisos.push(`${salud.cartera_huerfana} ${salud.cartera_huerfana === 1 ? "cliente tiene" : "clientes tienen"} un vendedor que ya no existe`);
  return (
    <section aria-label="Alertas" className="flex flex-col gap-3">
      {esperando ? (
        <div role="alert" className="rounded-2xl border-2 border-bad bg-bad-soft px-4 py-3 text-bad-ink">
          <p className="font-display text-base font-semibold">Hay conversaciones sin asignar esperando</p>
          <p className="mt-1 text-sm">{esperando.mensaje}</p>
          <p className="mt-1 text-xs">El plazo de primera respuesta no controla a las conversaciones sin asignar: esta alerta es la única que las vigila.</p>
          <Link href={urlTablero(consulta, { filtro: "sin_asignar" })} className="mt-2 inline-block text-sm font-semibold underline underline-offset-4">Ver las conversaciones sin asignar</Link>
        </div>
      ) : null}
      {otras.map((a) => (
        <Nota key={a.codigo} tono={a.codigo === "SIN_ASIGNAR_ALTO" ? "warn" : "bad"}>
          {a.mensaje}
        </Nota>
      ))}
      {avisos.length ? (
        <Nota tono="warn">
          Para revisar:
          <ul>
            {avisos.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </Nota>
      ) : null}
      {salud.fallos_aplicar_24h > 0 ? <p className="text-xs text-muted-foreground">{`${salud.fallos_aplicar_24h} ${salud.fallos_aplicar_24h === 1 ? "asignación no llegó" : "asignaciones no llegaron"} a Chatwoot en las últimas 24 h.`}</p> : null}
    </section>
  );
}

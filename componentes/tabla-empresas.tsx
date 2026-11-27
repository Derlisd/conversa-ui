import { esIlimitado, nombreDeTipo, porcentajeDeTecho, type FilaTablero } from "@/lib/alertas";
import { formatearFecha, formatearNumero } from "@/lib/formato";
import estilos from "./tabla-empresas.module.css";

const ABREVIATURA: Record<string, string> = { WHATSAPP: "WA", SMS: "SMS", EMAIL: "EMAIL", WEBHOOK: "HOOK" };

/**
 * La barra de techo. **Con techo ilimitado (`null` o `0`) dice "sin techo"** y
 * no dibuja barra: una barra al 0% diría "no consumió nada", y una al 100% (el
 * `0` leído al revés) pintaría de rojo a toda empresa sin techo.
 *
 * Los umbrales son los mismos que `lib/alertas.ts` (80% / 100%, R10): la barra
 * y la alerta no pueden discrepar, porque salen del mismo porcentaje.
 */
function Presupuesto({ fila }: { fila: FilaTablero }) {
  const pct = porcentajeDeTecho(fila.mensajes_enviados, fila.techo_mensual);
  if (pct === null || esIlimitado(fila.techo_mensual)) {
    return <span className={estilos.ilimitado}>sin techo</span>;
  }
  const nivel = pct >= 100 ? estilos.alta : pct >= 80 ? estilos.media : "";
  return (
    <div className={estilos.presu}>
      <div
        className={`${estilos.barra} ${nivel}`}
        role="meter"
        aria-label={`Consumo del techo mensual de ${fila.nombre}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(pct, 100)}
        aria-valuetext={`${pct}%`}
      >
        <span style={{ width: `${Math.min(pct, 100)}%` }} />
      </div>
      <div className={estilos.cifra}>
        {formatearNumero(fila.mensajes_enviados)} / {formatearNumero(fila.techo_mensual as number)}
      </div>
    </div>
  );
}

export function TablaEmpresas({ filas }: { filas: FilaTablero[] }) {
  return (
    <section className={estilos.caja} aria-labelledby="titulo-empresas">
      <div className={estilos.cab}>
        <h2 id="titulo-empresas">Empresas</h2>
      </div>
      {filas.length === 0 ? (
        <p className={estilos.vacia}>Todavía no hay ninguna empresa dada de alta.</p>
      ) : (
        <div className={estilos.scroll}>
          <table className={estilos.tabla}>
            <thead>
              <tr>
                <th scope="col">Empresa</th>
                <th scope="col">Canales</th>
                <th scope="col" className={estilos.num}>
                  Mensajes (30 d)
                </th>
                <th scope="col">Techo mensual</th>
                <th scope="col" className={estilos.num}>
                  Fallados (30 d)
                </th>
                <th scope="col">Alta</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.id}>
                  <td>
                    <div className={estilos.empresa}>
                      {f.nombre}
                      {f.estado === "SUSPENDIDO" ? <span className={estilos.suspendida}>Suspendida</span> : null}
                    </div>
                    {f.ruc ? <div className={estilos.ruc}>RUC {f.ruc}</div> : null}
                  </td>
                  <td>
                    {f.canales.length === 0 ? (
                      <span className={estilos.sin}>sin canales</span>
                    ) : (
                      <div className={estilos.canales}>
                        {f.canales.map((c) => (
                          <span
                            key={c.id}
                            className={`${estilos.ch} ${c.fallando ? estilos.roto : estilos.vivo}`}
                            title={`${nombreDeTipo(c.tipo)}${c.fallando ? ": fallando en las últimas 24 h" : ""}`}
                          >
                            {c.fallando ? "! " : ""}
                            {ABREVIATURA[c.tipo] ?? c.tipo}
                            <span className={estilos.soloLector}>{c.fallando ? " (fallando)" : ""}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className={`${estilos.num} ${estilos.mono}`}>{formatearNumero(f.mensajes_enviados)}</td>
                  <td>
                    <Presupuesto fila={f} />
                  </td>
                  <td className={`${estilos.num} ${estilos.mono}`}>{formatearNumero(f.mensajes_fallados)}</td>
                  <td className={estilos.mono}>{formatearFecha(f.creado_en)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className={estilos.nota}>
        Los <b>fallados</b> ya están contados dentro de los mensajes: es la misma cifra que muestra Consumo. Las
        alertas de arriba miran siempre las últimas 24 horas; estas columnas, los últimos 30 días.
      </p>
    </section>
  );
}

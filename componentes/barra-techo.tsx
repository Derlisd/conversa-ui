import { nivelDeTecho, porcentajeDeTecho } from "@/lib/alertas";
import { formatearNumero } from "@/lib/formato";
import estilos from "./barra-techo.module.css";

/**
 * El consumo de una empresa frente a su techo: la cifra y el dibujo salen **de la misma lectura**
 * (`enviados`, `techo`): esta función los calcula una sola vez y los pinta los dos, así que no pueden
 * divergir.
 *
 * **`null` y `0` son ilimitado**: dice "Sin techo" y no dibuja barra (una al 0% diría "no consumió nada";
 * una al 100%, el `0` leído al revés, pintaría de rojo a toda empresa sin techo). El umbral sale de
 * `nivelDeTecho`, el mismo que usa la alerta de "Hoy".
 *
 * Y NO promete que el techo corte nada: sólo se guarda y se muestra (§4 del diseño).
 */
export function BarraDeTecho({ nombre, enviados, techo }: { nombre: string; enviados: number; techo: number | null }) {
  const pct = porcentajeDeTecho(enviados, techo);
  if (pct === null) {
    return (
      <div className={estilos.bloque}>
        <p className={estilos.cifra}>
          <b>{formatearNumero(enviados)}</b> mensajes enviados
        </p>
        <p className={estilos.ilimitado}>Sin techo</p>
      </div>
    );
  }
  const nivel = nivelDeTecho(pct);
  const ancho = Math.min(pct, 100);
  return (
    <div className={estilos.bloque}>
      <p className={estilos.cifra}>
        <b>{formatearNumero(enviados)}</b> de {formatearNumero(techo as number)} mensajes · <span className={estilos.pct}>{pct}%</span>
      </p>
      <div
        className={nivel ? `${estilos.barra} ${estilos[nivel]}` : estilos.barra}
        role="meter"
        aria-label={`Consumo del techo mensual de ${nombre}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={ancho}
        aria-valuetext={`${pct}%`}
      >
        <span style={{ width: `${ancho}%` }} />
      </div>
    </div>
  );
}

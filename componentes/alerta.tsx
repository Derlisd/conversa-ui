import Link from "next/link";
import type { Alerta } from "@/lib/alertas";
import estilos from "./alerta.module.css";

/** Una alerta con su botón. Sin botón no hay alerta (§5: nada de avisos que sólo informan). */
export function AlertaItem({ alerta, fuerte }: { alerta: Alerta; fuerte: boolean }) {
  return (
    <li className={alerta.severidad === "media" ? `${estilos.alerta} ${estilos.media}` : estilos.alerta}>
      <div className={estilos.franja} aria-hidden="true" />
      <div className={estilos.texto}>
        <p className={estilos.titulo}>
          <span className={estilos.nivel}>{alerta.severidad === "alta" ? "Urgente: " : "Atención: "}</span>
          {alerta.titulo}
        </p>
        <p className={estilos.detalle}>{alerta.detalle}</p>
      </div>
      <div className={estilos.accion}>
        <Link href={alerta.accion.href} className={fuerte ? `${estilos.btn} ${estilos.fuerte}` : estilos.btn}>
          {alerta.accion.texto}
        </Link>
      </div>
    </li>
  );
}

export const TEXTO_SIN_ALERTAS = "Nada necesita tu atención ahora.";

/**
 * "Necesita tu atención". Sin alertas dice, con palabras, que no hay nada: una
 * sección vacía se lee como si la pantalla no hubiera cargado.
 */
export function Alertas({ alertas }: { alertas: Alerta[] }) {
  if (alertas.length === 0) {
    return (
      <p className={estilos.vacio} role="status">
        {TEXTO_SIN_ALERTAS}
      </p>
    );
  }
  return (
    <ul className={estilos.lista} aria-labelledby="titulo-alertas">
      {alertas.map((a, i) => (
        <AlertaItem key={`${a.clase}-${a.empresaId}`} alerta={a} fuerte={i === 0 && a.severidad === "alta"} />
      ))}
    </ul>
  );
}

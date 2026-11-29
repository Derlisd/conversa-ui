import Link from "next/link";
import type { Alerta, GrupoAlertas } from "@/lib/alertas";
import { formatearFecha } from "@/lib/formato";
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
        {alerta.desde !== null && <p className={estilos.desde}>
            {alerta.desdeRotulo ?? "Desde el"} {formatearFecha(alerta.desde)}
          </p>}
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
export function Alertas({ grupos }: { grupos: GrupoAlertas[] }) {
  if (grupos.length === 0) {
    return (
      <p className={estilos.vacio} role="status">
        {TEXTO_SIN_ALERTAS}
      </p>
    );
  }
  // El nombre de la lista es el encabezado oculto de la página (`id="titulo-alertas"` en `hoy/page.tsx`): una sola forma.
  // Un grupo por empresa: con muchas clases y empresas una lista plana intercala las alertas y tapa cuál está en llamas.
  // El botón fuerte es sólo el de la primera alerta alta de toda la pantalla.
  const primera = grupos.findIndex((g) => g.peor === "alta");
  return (
    <ul className={estilos.grupos} aria-labelledby="titulo-alertas">
      {grupos.map((g, gi) => (
        <li key={g.empresaId ?? "servicio"} className={estilos.grupo}>
          {/* El slug va al lado del nombre porque dos empresas pueden llamarse igual: sin él, dos grupos
              distintos se leen idénticos y no hay forma de saber a cuál llamar. */}
          <h3 className={estilos.empresa}>
            {g.nombre}
            {g.slug !== null && <span className={estilos.slug}>{g.slug}</span>}
          </h3>
          <ul className={estilos.lista}>
            {g.alertas.map((a, i) => (
              <AlertaItem key={`${a.clase}-${i}`} alerta={a} fuerte={gi === primera && i === 0 && a.severidad === "alta"} />
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

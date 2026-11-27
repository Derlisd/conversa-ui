import estilos from "./hoy.module.css";

/**
 * El esqueleto de "Hoy" mientras el servidor lee el tablero. También es lo que
 * le dice a Next que esta ruta tiene su propio límite de `Suspense`: sin él, la
 * navegación hacia `/hoy` espera al dato entero (y Next lo avisa en dev).
 *
 * El título va ya, con el texto verdadero; lo que todavía no se sabe se dice
 * con palabras ("Mirando…"), no con una sección vacía.
 */
export default function CargandoHoy() {
  return (
    <div role="status">
      <div className={estilos.encabezado}>
        <div>
          <h1>Hoy</h1>
          <p className={estilos.sub}>Mirando cómo está cada empresa…</p>
        </div>
      </div>
    </div>
  );
}

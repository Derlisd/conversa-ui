import estilos from "./cargando.module.css";

/**
 * Ruling P2-H: el lienzo mientras la sesión se resuelve. **Una sola copia, para la consola y para el panel**: la ausencia de
 * este `<noscript>` en el panel fue un bug (sin JavaScript, "Cargando…" eterno y ninguna explicación) justo porque la
 * estructura se copió y las seis líneas no. Lo que cambia entre pantallas es el texto de `sinJs`; el mecanismo no.
 *
 * El `Suspense` que lo usa sólo se resuelve con JavaScript: el HTML trae el contenido en un bloque oculto y es un `<script>`
 * inline el que lo cambia por el `fallback`. Sin JS lo único que se ve es esto, así que tiene que decir algo cierto en ambos casos:
 *   - con JS, "Cargando…" dura un instante y se reemplaza;
 *   - sin JS, el `<noscript>` esconde el "Cargando…" (mentira: nunca termina) y dice por qué el lienzo no se llena.
 * Verificado con `javaScriptEnabled: false`: el `<noscript>` se renderiza y se ve (ojo: `getByText` no lo encuentra,
 * `locator("noscript p")` sí).
 * Nada por temporizador: una pista a los N segundos también le aparecería a quien tiene JS y carga lento, y le mentiría.
 */
export function Cargando({ sinJs }: { sinJs: string }) {
  return (
    <div role="status">
      <p className={`${estilos.cargando} ${estilos.soloConJs}`}>Cargando…</p>
      <noscript>
        <style>{`.${estilos.soloConJs}{display:none}`}</style>
        <p className={estilos.sinJs}>{sinJs}</p>
      </noscript>
    </div>
  );
}

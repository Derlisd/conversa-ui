/** Junta los pedidos de recarga que llegan seguidos (una acción masiva, un corte) en una sola vuelta, sin perder nunca el último. */

export type Recargas<P> = { pedir(...partes: P[]): void; parar(): void };

type Tiempos = {
  /** Se espera a que pasen estos ms sin pedidos… */
  quieto: number;
  /** …pero no más que estos desde el primero. */
  maximo: number;
  /** Lo mínimo entre el comienzo de una recarga y el de la siguiente. */
  pausa?: () => number;
};

/** `hacer` nunca corre dos veces a la vez: lo que se pide mientras tanto se hace al terminar. */
export function agruparRecargas<P>(hacer: (partes: ReadonlySet<P>) => Promise<unknown>, { quieto, maximo, pausa }: Tiempos): Recargas<P> {
  let pendientes = new Set<P>();
  let primero = 0;
  let ultimo = 0;
  let empezo = -Infinity;
  let corriendo = false;
  let turno: ReturnType<typeof setTimeout> | undefined;

  function programar() {
    clearTimeout(turno);
    if (corriendo || !pendientes.size) return;
    const cuando = Math.max(Math.min(ultimo + quieto, primero + maximo), empezo + (pausa?.() ?? 0));
    turno = setTimeout(() => void correr(), Math.max(0, cuando - Date.now()));
  }

  async function correr() {
    const partes = pendientes;
    pendientes = new Set();
    corriendo = true;
    empezo = Date.now();
    try {
      await hacer(partes);
    } catch {
      // Cada parte muestra su propio error.
    } finally {
      corriendo = false;
      programar();
    }
  }

  return {
    pedir(...partes) {
      ultimo = Date.now();
      if (!pendientes.size) primero = ultimo;
      for (const p of partes) pendientes.add(p);
      programar();
    },
    parar() {
      clearTimeout(turno);
      pendientes = new Set();
    },
  };
}

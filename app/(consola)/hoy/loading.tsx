import { PageHeader, Esqueleto } from "@/components/ui";

/**
 * El esqueleto de "Hoy" mientras el servidor lee el tablero. También es lo que
 * le dice a Next que esta ruta tiene su propio límite de `Suspense`: sin él, la
 * navegación hacia `/hoy` espera al dato entero (y Next lo avisa en dev).
 *
 * El título va ya, con el texto verdadero; lo que todavía no se sabe se dice
 * con palabras ("Mirando…"), y la tabla, con la forma que va a tener.
 */
export default function CargandoHoy() {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader titulo="Hoy" descripcion="Mirando cómo está cada empresa…" />
      <Esqueleto.Tabla columnas={5} filas={5} />
    </div>
  );
}

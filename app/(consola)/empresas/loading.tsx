import { Esqueleto } from "@/components/ui";

/** Mientras el servidor lee: la forma de una tabla, no un spinner. También le da a la ruta su límite de `Suspense`. */
export default function CargandoEmpresas() {
  return <Esqueleto.Tabla columnas={4} filas={6} />;
}

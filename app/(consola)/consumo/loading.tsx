import { Esqueleto } from "@/components/ui";

/** Mientras el servidor lee consumo y tablero: tarjetas con la forma de las fichas de empresa. */
export default function CargandoConsumo() {
  return <Esqueleto.Tarjetas n={4} />;
}

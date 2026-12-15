import { Esqueleto } from "@/components/ui";

/** Mientras el servidor lee los costos de todas las empresas. */
export default function CargandoCostosEmpresas() {
  return <Esqueleto.Tarjetas n={4} />;
}

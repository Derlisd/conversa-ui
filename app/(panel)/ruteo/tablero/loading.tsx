import { Esqueleto, PageHeader } from "@/components/ui";

export default function CargandoTablero() {
  return (
    <>
      <PageHeader eyebrow="Atención" titulo="Tablero" />
      <Esqueleto.Tabla columnas={5} />
    </>
  );
}

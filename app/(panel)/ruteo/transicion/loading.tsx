import { Esqueleto, PageHeader } from "@/components/ui";

export default function CargandoTransicion() {
  return (
    <>
      <PageHeader eyebrow="Atención" titulo="Transición desde los números viejos" />
      <Esqueleto.Tabla columnas={3} />
    </>
  );
}

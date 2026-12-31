import { Esqueleto, PageHeader } from "@/components/ui";

export default function CargandoAprender() {
  return (
    <>
      <PageHeader eyebrow="Bot" titulo="Lo que el bot no supo" />
      <Esqueleto.Formulario campos={5} />
    </>
  );
}

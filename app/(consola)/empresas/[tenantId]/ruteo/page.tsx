import { IdentidadEmpresa } from "@/componentes/identidad-empresa";
import { PageHeader } from "@/components/ui";
import { leerEmpresa, leerRuteoDeEmpresa } from "@/lib/operador";
import { Migas } from "../../../migas";
import { PestanasEmpresa } from "../pestanas";
import { ResumenRuteo } from "./resumen";

export const metadata = { title: "Derivación a vendedores de la empresa — Novasis Conecta" };

/** El ruteo de UNA empresa, solo para mirar: estado, salud y alertas de hoy. Quien lo configura es la propia empresa desde su panel. */
export default async function RuteoDeEmpresa({ params }: { params: Promise<{ tenantId: string }> }) {
  const { tenantId } = await params;
  const empresa = await leerEmpresa(tenantId);
  const ruteo = await leerRuteoDeEmpresa(empresa.id);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow={<Migas href="/empresas">Empresas</Migas>}
        titulo="Derivación a vendedores"
        descripcion={
          <>
            de <b>{empresa.nombre}</b>
            <IdentidadEmpresa slug={empresa.slug} ruc={empresa.ruc} />
          </>
        }
      />
      <PestanasEmpresa tenantId={empresa.id} actual="ruteo" />
      <ResumenRuteo ruteo={ruteo} />
    </div>
  );
}

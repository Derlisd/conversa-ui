import { IdentidadEmpresa } from "@/componentes/identidad-empresa";
import { PageHeader } from "@/components/ui";
import { leerEmpresa, leerIntegracionCrmDeEmpresa, leerMetricasCrm, leerMuestraValidador } from "@/lib/operador";
import { Migas } from "../../../migas";
import { PestanasEmpresa } from "../pestanas";
import { PrivacidadContacto } from "../contactos/privacidad";
import { FormularioIntegracionDeEmpresa } from "./formulario";
import { MetricasIntegracion } from "./metricas";

export const metadata = { title: "Integración CRM de la empresa — Novasis Conecta" };

/** La integración con el CRM de UNA empresa: la configuración, las métricas del mes, la muestra del validador y la privacidad de un contacto. */
export default async function IntegracionCrmDeEmpresa({ params }: { params: Promise<{ tenantId: string }> }) {
  const { tenantId } = await params;
  const empresa = await leerEmpresa(tenantId);
  const [datos, metricas, muestra] = await Promise.all([leerIntegracionCrmDeEmpresa(empresa.id), leerMetricasCrm(empresa.id), leerMuestraValidador(empresa.id)]);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow={<Migas href="/empresas">Empresas</Migas>}
        titulo="Integración CRM"
        descripcion={
          <>
            de <b>{empresa.nombre}</b>
            <IdentidadEmpresa slug={empresa.slug} ruc={empresa.ruc} />
          </>
        }
      />
      <PestanasEmpresa tenantId={empresa.id} actual="integracion-crm" />
      <FormularioIntegracionDeEmpresa tenantId={empresa.id} datos={datos} />
      <MetricasIntegracion metricas={metricas} muestra={muestra} />
      <PrivacidadContacto tenantId={empresa.id} />
    </div>
  );
}

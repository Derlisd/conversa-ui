import { unstable_rethrow } from "next/navigation";
import { IdentidadEmpresa } from "@/componentes/identidad-empresa";
import { PageHeader } from "@/components/ui";
import { leerPagosOpcionales } from "@/lib/bot-pagos";
import { leerBotDeEmpresa, leerEmpresa, leerPagosDelBotDeEmpresa, leerPlantillasDelBotDeEmpresa } from "@/lib/operador";
import { Migas } from "../../../migas";
import { PestanasEmpresa } from "../pestanas";
import { FormularioBotDeEmpresa } from "./formulario";

export const metadata = { title: "Bot de la empresa — Novasis Conecta" };

/** Las plantillas son opcionales: si fallan, la pantalla sigue (un 404 o un redirect sí se propagan). */
async function plantillasOpcionales(tenantId: string) {
  try {
    return await leerPlantillasDelBotDeEmpresa(tenantId);
  } catch (error) {
    unstable_rethrow(error);
    return {};
  }
}

/**
 * El bot de UNA empresa, con el mismo formulario del panel. La empresa sale de la lista de empresas del operador: una que no está ahí
 * —un id inventado o ajeno— da 404. Los medios de pago de la tienda (sin ERP o sin respuesta) no bloquean la pantalla.
 */
export default async function BotDeEmpresa({ params }: { params: Promise<{ tenantId: string }> }) {
  const { tenantId } = await params;
  const empresa = await leerEmpresa(tenantId);
  const [bot, plantillas, pagos] = await Promise.all([leerBotDeEmpresa(empresa.id), plantillasOpcionales(empresa.id), leerPagosOpcionales(() => leerPagosDelBotDeEmpresa(empresa.id))]);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow={<Migas href="/empresas">Empresas</Migas>}
        titulo="Bot"
        descripcion={
          <>
            de <b>{empresa.nombre}</b>
            <IdentidadEmpresa slug={empresa.slug} ruc={empresa.ruc} />
          </>
        }
      />
      <PestanasEmpresa tenantId={empresa.id} actual="bot" />
      <FormularioBotDeEmpresa tenantId={empresa.id} bot={bot} plantillas={plantillas} pagos={pagos.pagos} avisoSinErp={pagos.sinErp} entregas={pagos.entregas} />
    </div>
  );
}

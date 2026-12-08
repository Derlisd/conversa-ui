import { leerEmpresa } from "@/lib/operador";
import { FormularioCanal } from "./formulario";

export const metadata = { title: "Dar de alta un canal — Novasis Conecta" };

export default async function NuevoCanal({ params }: { params: Promise<{ tenantId: string }> }) {
  const { tenantId } = await params;
  const empresa = await leerEmpresa(tenantId);

  return <FormularioCanal tenantId={empresa.id} nombreEmpresa={empresa.nombre} slug={empresa.slug} ruc={empresa.ruc} />;
}

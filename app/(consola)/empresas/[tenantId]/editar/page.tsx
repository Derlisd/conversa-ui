import { leerEmpresa } from "@/lib/operador";
import { FormularioEditar } from "./formulario";

export const metadata = { title: "Editar empresa — Novasis Conecta" };

export default async function EditarEmpresa({ params }: { params: Promise<{ tenantId: string }> }) {
  const { tenantId } = await params;
  const empresa = await leerEmpresa(tenantId);
  return <FormularioEditar tenantId={empresa.id} nombre={empresa.nombre} slug={empresa.slug} ruc={empresa.ruc} />;
}

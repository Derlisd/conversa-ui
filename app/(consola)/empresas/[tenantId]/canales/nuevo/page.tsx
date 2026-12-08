import { notFound } from "next/navigation";
import { leerEmpresas } from "@/lib/operador";
import { FormularioCanal } from "./formulario";

export const metadata = { title: "Dar de alta un canal — Conversa" };

export default async function NuevoCanal({ params }: { params: Promise<{ tenantId: string }> }) {
  const { tenantId } = await params;
  const empresa = (await leerEmpresas()).find((e) => e.id === tenantId);
  if (!empresa) notFound();

  return <FormularioCanal tenantId={empresa.id} nombreEmpresa={empresa.nombre} />;
}

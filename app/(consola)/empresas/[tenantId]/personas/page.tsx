import { notFound } from "next/navigation";
import { leerEmpresas } from "@/lib/operador";
import { FormularioPersona } from "./formulario";

export const metadata = { title: "Dar de alta una persona — Conversa" };

/**
 * El nombre de la empresa sale de la lista de empresas del operador, no de un
 * endpoint por id (no existe): una empresa que no está en esa lista —un id
 * inventado o ajeno— da 404, nunca otra cosa. Lo que no se puede ver, no existe.
 */
export default async function PersonasDeEmpresa({
  params,
  searchParams,
}: {
  params: Promise<{ tenantId: string }>;
  searchParams: Promise<{ nueva?: string }>;
}) {
  const { tenantId } = await params;
  const { nueva } = await searchParams;
  const empresa = (await leerEmpresas()).find((e) => e.id === tenantId);
  if (!empresa) notFound();

  return <FormularioPersona tenantId={empresa.id} nombreEmpresa={empresa.nombre} empresaNueva={nueva === "1"} />;
}

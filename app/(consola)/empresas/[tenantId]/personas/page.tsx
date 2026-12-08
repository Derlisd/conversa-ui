import { leerEmpresa } from "@/lib/operador";
import { FormularioPersona } from "./formulario";

export const metadata = { title: "Dar de alta una persona — Novasis Conecta" };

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
  const empresa = await leerEmpresa(tenantId);

  return <FormularioPersona tenantId={empresa.id} nombreEmpresa={empresa.nombre} slug={empresa.slug} ruc={empresa.ruc} empresaNueva={nueva === "1"} />;
}

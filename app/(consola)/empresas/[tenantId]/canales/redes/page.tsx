import { leerEmpresa } from "@/lib/operador";
import { ConectarRedes } from "./conectar-redes";

export const metadata = { title: "Conectar Instagram y Facebook — Novasis Conecta" };

export default async function PaginaDeRedes({ params }: { params: Promise<{ tenantId: string }> }) {
  const { tenantId } = await params;
  const empresa = await leerEmpresa(tenantId);

  return <ConectarRedes tenantId={empresa.id} nombreEmpresa={empresa.nombre} slug={empresa.slug} ruc={empresa.ruc} />;
}

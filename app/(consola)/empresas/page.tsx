import Link from "next/link";
import { Plus } from "lucide-react";
import { Button, PageHeader } from "@/components/ui";
import { formatearFecha } from "@/lib/formato";
import { leerConsulta } from "@/lib/listado";
import { leerEmpresasPagina } from "@/lib/operador";
import { CONFIG_EMPRESAS } from "./config";
import { ListaEmpresas } from "./lista";

export const metadata = { title: "Empresas — Novasis Conecta" };

/**
 * La lista de empresas, paginada en el servidor: búsqueda, filtros y orden viajan en la URL (`?q=&estado=&canales=&orden=&dir=&pagina=`).
 * Una falla de la API lanza (la atrapa `../error.tsx`): no se pinta "todavía no hay ninguna empresa" sobre una lista que no se pudo leer.
 */
export default async function Empresas({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const consulta = leerConsulta(await searchParams, CONFIG_EMPRESAS);
  const pagina = await leerEmpresasPagina(consulta);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        titulo="Empresas"
        descripcion="Las empresas clientes y las personas que entran a cada una."
        acciones={
          <Button asChild>
            <Link href="/empresas/nueva">
              <Plus aria-hidden />
              Nueva empresa
            </Link>
          </Button>
        }
      />
      <ListaEmpresas
        consulta={consulta}
        total={pagina.total}
        empresas={pagina.items.map((e) => ({
          id: e.id,
          nombre: e.nombre,
          slug: e.slug,
          ruc: e.ruc,
          suspendida: e.estado === "SUSPENDIDO",
          canales: e.cantidad_canales,
          alta: formatearFecha(e.creado_en),
        }))}
      />
    </div>
  );
}

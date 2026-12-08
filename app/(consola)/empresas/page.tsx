import Link from "next/link";
import { Plus } from "lucide-react";
import { Button, PageHeader } from "@/components/ui";
import { formatearFecha } from "@/lib/formato";
import { leerEmpresas } from "@/lib/operador";
import { ListaEmpresas } from "./lista";

export const metadata = { title: "Empresas — Conversa" };

/**
 * La lista de empresas y, por fila, el camino a dar de alta una persona.
 * Una falla de la API lanza (la atrapa `../error.tsx`): no se pinta "todavía no
 * hay ninguna empresa" sobre una lista que no se pudo leer.
 */
export default async function Empresas() {
  const empresas = await leerEmpresas();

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
        empresas={empresas.map((e) => ({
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

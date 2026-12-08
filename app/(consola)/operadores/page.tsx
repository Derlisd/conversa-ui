import { PageHeader } from "@/components/ui";
import { formatearFecha } from "@/lib/formato";
import { leerConsulta } from "@/lib/listado";
import { leerOperadores } from "@/lib/operador";
import { AltaOperador } from "./alta";
import { CONFIG_OPERADORES } from "./config";
import { TablaOperadores } from "./tabla";

export const metadata = { title: "Operadores — Conversa" };

/** Quién puede entrar a esta consola: lista paginada en el servidor, alta por email y baja. */
export default async function Operadores({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const consulta = leerConsulta(await searchParams, CONFIG_OPERADORES);
  const pagina = await leerOperadores(consulta);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader titulo="Operadores" descripcion="Las personas que pueden entrar a esta consola y administrar todas las empresas." />
      <TablaOperadores
        consulta={consulta}
        total={pagina.total}
        operadores={pagina.items.map((o) => ({ usuario_id: o.usuario_id, email: o.email, alta: o.alta ? formatearFecha(o.alta) : null, bloqueada: o.bloqueada === true }))}
      />
      <AltaOperador />
    </div>
  );
}

import Link from "next/link";
import { UserPlus } from "lucide-react";
import { Button, Etiqueta, Nota, PageHeader } from "@/components/ui";
import { formatearFecha } from "@/lib/formato";
import { leerConsulta } from "@/lib/listado";
import { leerEmpresa, leerPersonas } from "@/lib/operador";
import { leerSesion } from "@/lib/sesion";
import { Migas } from "../../migas";
import { AccionesEmpresa } from "./acciones-empresa";
import { CONFIG_PERSONAS } from "./config";
import { PestanasEmpresa } from "./pestanas";
import { TablaPersonas } from "./tabla-personas";

export const metadata = { title: "Empresa — Novasis Conecta" };

/**
 * La ficha de una empresa: sus datos y acciones arriba, las secciones como pestañas (Personas es la primera y se
 * ve acá). La lista de personas se lee en el servidor con los parámetros de la URL.
 */
export default async function FichaDeEmpresa({
  params,
  searchParams,
}: {
  params: Promise<{ tenantId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { tenantId } = await params;
  const crudos = await searchParams;
  const empresa = await leerEmpresa(tenantId);
  const consulta = leerConsulta(crudos, CONFIG_PERSONAS);
  const personas = await leerPersonas(empresa.id, consulta);
  const sesion = await leerSesion();
  const suspendida = empresa.estado === "SUSPENDIDO";

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow={<Migas href="/empresas">Empresas</Migas>}
        titulo={
          <span className="inline-flex flex-wrap items-center gap-3">
            {empresa.nombre}
            {suspendida ? <Etiqueta tono="warn">Suspendida</Etiqueta> : <Etiqueta tono="ok">Activa</Etiqueta>}
          </span>
        }
        descripcion={
          <span className="font-mono text-xs">
            {empresa.slug}
            {empresa.ruc ? ` · RUC ${empresa.ruc}` : ""} · alta {formatearFecha(empresa.creado_en)}
          </span>
        }
        acciones={<AccionesEmpresa tenantId={empresa.id} nombre={empresa.nombre} suspendida={suspendida} />}
      />
      {crudos.r === "editada" ? (
        <div role="status">
          <Nota tono="ok">Cambios guardados.</Nota>
        </div>
      ) : null}
      {suspendida ? (
        <Nota tono="warn">
          Esta empresa está suspendida{empresa.suspendido_en ? ` desde el ${formatearFecha(empresa.suspendido_en)}` : ""}: sus personas no pueden entrar.
          {empresa.suspension_motivo ? <> Motivo: {empresa.suspension_motivo}</> : null}
        </Nota>
      ) : null}
      <PestanasEmpresa tenantId={empresa.id} actual="personas" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-mono text-[11px] font-medium tracking-[0.13em] text-muted-foreground uppercase">Personas de la empresa</h2>
        <Button asChild>
          <Link href={`/empresas/${empresa.id}/personas`}>
            <UserPlus aria-hidden />
            Dar de alta una persona
          </Link>
        </Button>
      </div>
      <TablaPersonas tenantId={empresa.id} usuarioPropio={sesion?.usuarioId ?? ""} consulta={consulta} total={personas.total} personas={personas.items.map((p) => ({ ...p, alta: formatearFecha(p.alta), ultimoIngreso: p.ultimo_ingreso ? formatearFecha(p.ultimo_ingreso) : null }))} />
    </div>
  );
}

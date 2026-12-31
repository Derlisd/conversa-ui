import { connection } from "next/server";
import { IdentidadEmpresa } from "@/componentes/identidad-empresa";
import { PageHeader } from "@/components/ui";
import { Seccion } from "@/app/(panel)/costos/seccion";
import { nombreDeMes } from "@/lib/costos";
import { MES, mesDeAsuncion } from "@/lib/costos-operador";
import { leerAvisosDeEmpresa, leerCondiciones, leerDetalleCostos } from "@/lib/costos-operador-servidor";
import { leerCanales, leerEmpresa } from "@/lib/operador";
import { AccionConDialogo } from "../../../accion-con-dialogo";
import { completarSinDato } from "../../../costos-empresas/acciones";
import { AvisosDeLaEmpresa } from "../../../costos-empresas/avisos";
import { SelectorDeMes } from "../../../costos-empresas/selector-mes";
import { Migas } from "../../../migas";
import { PestanasEmpresa } from "../pestanas";
import { ClavePropia } from "./clave-propia";
import { Condiciones } from "./condiciones";
import { CuentaMeta } from "./cuenta-meta";
import { DetalleCostos } from "./detalle";

export const metadata = { title: "Costos de la empresa — Novasis Conecta" };

const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/**
 * Los costos de UNA empresa: el mes (costo de Novasis, venta, margen, quién paga, categorías y modelos), sus condiciones y la cuenta de Meta
 * de sus canales. La empresa sale de la lista del operador: un id inventado o ajeno da 404 y una sesión que no es de operador no llega
 * a ver nada (la API contesta 404 y la consola la manda a su panel).
 */
export default async function CostosDeEmpresa({ params, searchParams }: { params: Promise<{ tenantId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const { tenantId } = await params;
  const actual = mesDeAsuncion();
  const mesCrudo = uno((await searchParams).mes);
  const mes = MES.test(mesCrudo) ? mesCrudo : actual;
  const empresa = await leerEmpresa(tenantId);
  const [detalle, condiciones, canales, avisos] = await Promise.all([leerDetalleCostos(empresa.id, mes), leerCondiciones(empresa.id), leerCanales(empresa.id), leerAvisosDeEmpresa(empresa.id)]);
  const canalesMeta = canales.filter((c) => c.proveedor === "META_CLOUD");
  // Sin costos en espera (los pague quien los pague) no se ofrece completar: el botón solo podía contestar que no había nada.
  const haySinDato = condiciones.libro_habilitado && [...detalle.costo, ...detalle.por_pagador.flatMap((p) => p.costo)].some((i) => i.sin_dato > 0);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow={<Migas href="/costos-empresas">Costos por empresa</Migas>}
        titulo="Costos"
        descripcion={
          <>
            de <b>{empresa.nombre}</b>
            <IdentidadEmpresa slug={empresa.slug} ruc={empresa.ruc} />
          </>
        }
        acciones={<SelectorDeMes mes={mes} actual={actual} accion={`/empresas/${empresa.id}/costos`} />}
      />
      <PestanasEmpresa tenantId={empresa.id} actual="costos" />
      <AvisosDeLaEmpresa avisos={avisos} />
      <DetalleCostos d={detalle} />
      {haySinDato ? (
        <div>
          <AccionConDialogo
            accion={completarSinDato.bind(null, empresa.id)}
            boton="Completar lo que está sin dato de esta empresa"
            contexto={nombreDeMes(mes)}
            titulo="¿Completar lo que está sin dato?"
            mensaje={`Vamos a calcular, con la tarifa vigente, los costos de ${nombreDeMes(mes)} de ${empresa.nombre} que hoy no tienen importe. Quedan registrados como un ajuste calculado con tarifa; nunca se cambia un importe que ya se conoce, y lo que no tenga tarifa sigue sin dato.`}
            confirmar="Sí, completar"
            enCurso="Completando…"
          >
            <input type="hidden" name="mes" value={mes} />
          </AccionConDialogo>
        </div>
      ) : null}
      <Seccion id="condiciones" titulo="Condiciones" ayuda="Qué incluye su plan, cómo se controla el gasto y qué pasa si falla su clave propia de IA.">
        <Condiciones tenantId={empresa.id} condiciones={condiciones} />
      </Seccion>
      <ClavePropia tenantId={empresa.id} nombre={empresa.nombre} clave={condiciones.clave_propia} />
      {canalesMeta.length > 0 ? (
        <Seccion id="cuenta-meta" titulo="Cuenta de Meta de los canales" ayuda="Meta cobra y regala mensajes según la zona horaria y la moneda de la cuenta. Sin cargarlas, se supone Asunción y dólares y el costo queda estimado.">
          <div className="flex flex-col gap-3">
            {canalesMeta.map((c) => (
              <CuentaMeta key={c.id} tenantId={empresa.id} canalId={c.id} identificador={c.identificador} zonaGuardada={c.meta_zona_horaria ?? null} monedaGuardada={c.meta_moneda ?? null} />
            ))}
          </div>
        </Seccion>
      ) : null}
    </div>
  );
}

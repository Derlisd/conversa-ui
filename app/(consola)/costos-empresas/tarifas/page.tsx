import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Nota, PageHeader } from "@/components/ui";
import { Seccion } from "@/app/(panel)/costos/seccion";
import { CONFIG_TARIFAS, MES, mesDeAsuncion } from "@/lib/costos-operador";
import { leerFaltantes, leerTarifas } from "@/lib/costos-operador-servidor";
import { leerConsulta } from "@/lib/listado";
import { Migas } from "../../migas";
import { SelectorDeMes } from "../selector-mes";
import { Faltantes } from "./faltantes";
import { NuevaTarifa } from "./nueva";
import { TablaTarifas } from "./tabla";

export const metadata = { title: "Tarifas de costos — Novasis Conecta" };

const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/**
 * Las tarifas con las que se calcula lo que el proveedor no informa (IA por modelo, Meta por categoría y destino, tipo de cambio).
 * Arriba, lo que hoy está sin dato por falta de tarifa y el botón para completarlo; después el alta y la lista. Una tarifa nunca se
 * edita: se anula y se carga la correcta.
 */
export default async function Tarifas({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const crudos = await searchParams;
  const actual = mesDeAsuncion();
  const mesCrudo = uno(crudos.mes);
  const mes = MES.test(mesCrudo) ? mesCrudo : actual;
  const fq = uno(crudos.fq).trim().slice(0, 100);
  const fpagina = /^\d{1,5}$/.test(uno(crudos.fpagina)) && Number(uno(crudos.fpagina)) >= 1 ? Number(uno(crudos.fpagina)) : 1;
  const consulta = leerConsulta(crudos, CONFIG_TARIFAS);
  const [tarifas, faltantes] = await Promise.all([leerTarifas(consulta), leerFaltantes(mes, fq, fpagina, 10)]);
  // Los parámetros de la lista de abajo viajan en el formulario de búsqueda de los faltantes para no perderse.
  const deLista = Object.entries(crudos).flatMap(([k, val]) => (["q", "pagina", "tamanio", "orden", "dir", "tipo", "moneda", "incluir_anuladas"].includes(k) && typeof val === "string" ? [[k, val] as [string, string]] : []));
  // Una página de faltantes que ya no existe (otra búsqueda u otro mes, una URL vieja): a la última, no una tabla vacía.
  const ultima = Math.max(1, Math.ceil(faltantes.total / faltantes.tamanio));
  if (fpagina > ultima) {
    const p = new URLSearchParams(deLista);
    if (mes !== actual) p.set("mes", mes);
    if (fq) p.set("fq", fq);
    if (ultima > 1) p.set("fpagina", String(ultima));
    redirect(`/costos-empresas/tarifas${p.size ? `?${p}` : ""}#faltantes`);
  }
  return (
    <div className="flex flex-col gap-4">
      <PageHeader eyebrow={<Migas href="/costos-empresas">Costos por empresa</Migas>} titulo="Tarifas" descripcion="Los precios con los que se calcula lo que el proveedor no informa: IA por modelo, mensajes de Meta por categoría y destino, y el tipo de cambio." acciones={<SelectorDeMes mes={mes} actual={actual} consulta={consulta} accion="/costos-empresas/tarifas" />} />
      <Nota tono="info">
        <b>Cargalas desde la tabla oficial de Meta.</b> No inventes precios: si una tarifa está mal, todo lo que se complete con ella queda mal. Para cambiar una, anulala y cargá la correcta.
      </Nota>
      <Faltantes pagina={faltantes} mes={mes} actual={actual} q={fq} parametrosDeLista={deLista} />
      <Seccion id="nueva" titulo="Cargar una tarifa" ayuda="Una tarifa nueva rige desde el día que elijas. Lo ya calculado no cambia.">
        <NuevaTarifa />
      </Seccion>
      <Seccion id="lista" titulo="Tarifas cargadas">
        <TablaTarifas filas={tarifas.items} consulta={consulta} total={tarifas.total} />
      </Seccion>
    </div>
  );
}

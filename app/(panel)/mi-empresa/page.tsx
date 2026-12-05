import Link from "next/link";
import { connection } from "next/server";
import { BarraDeTecho } from "@/componentes/barra-techo";
import { formatearNumero } from "@/lib/formato";
import { excesoDeTecho, leerMiEmpresa } from "@/lib/panel";
import estilos from "../panel.module.css";

export const metadata = { title: "Mi empresa — Conversa" };

/**
 * El panel del tenant: ¿cómo está mi empresa? Una sola lectura (`GET /mi-empresa`); el consumo y el techo salen
 * de ella con `BarraDeTecho`, que ya sabe que `null` y `0` son "Sin techo".
 */
export default async function MiEmpresa() {
  await connection();
  const empresa = await leerMiEmpresa();
  const exceso = excesoDeTecho(empresa.consumo_del_mes, empresa.techo_mensual);
  return (
    <>
      <h1 className={estilos.titulo}>{empresa.nombre}</h1>
      <p className={estilos.sub}>El panel de tu empresa.</p>
      <section className={estilos.tarjeta} aria-label="Consumo del mes">
        <h2 className={estilos.subtitulo}>Consumo de este mes</h2>
        <BarraDeTecho nombre={empresa.nombre} enviados={empresa.consumo_del_mes} techo={empresa.techo_mensual} />
        {exceso !== null ? (
          <p className={estilos.estado} role="status">
            Te pasaste del techo mensual por {formatearNumero(exceso)} mensajes.
          </p>
        ) : null}
        {empresa.estado === "SUSPENDIDO" ? <p className={estilos.estado}>Tu empresa está suspendida.</p> : null}
      </section>
      <p className={estilos.estado}>
        <Link href="/canales">Ver los canales de tu empresa</Link>
      </p>
      <p className={estilos.estado}>
        Quién puede mandar en tu nombre: <Link href="/llaves">llaves de API</Link>, <Link href="/hosts">hosts permitidos</Link> y{" "}
        <Link href="/webhooks">webhooks</Link>.
      </p>
    </>
  );
}

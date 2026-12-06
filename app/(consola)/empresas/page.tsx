import Link from "next/link";
import { formatearFecha } from "@/lib/formato";
import { leerEmpresas } from "@/lib/operador";
import estilos from "./empresas.module.css";

export const metadata = { title: "Empresas — Conversa" };

/**
 * La lista de empresas y, por fila, el camino a dar de alta una persona.
 * Una falla de la API lanza (la atrapa `../error.tsx`): no se pinta "todavía no
 * hay ninguna empresa" sobre una lista que no se pudo leer.
 */
export default async function Empresas() {
  const empresas = await leerEmpresas();

  return (
    <>
      <div className={estilos.encabezado}>
        <div>
          <h1>Empresas</h1>
          <p className={estilos.sub}>Las empresas clientes y las personas que entran a cada una.</p>
        </div>
        <Link href="/empresas/nueva" className={estilos.primario}>
          Nueva empresa
        </Link>
      </div>

      <section className={estilos.caja} aria-label="Empresas">
        {empresas.length === 0 ? (
          <p className={estilos.vacia}>Todavía no hay ninguna empresa dada de alta.</p>
        ) : (
          <div className={estilos.scroll}>
            <table className={estilos.tabla}>
              <thead>
                <tr>
                  <th scope="col">Empresa</th>
                  <th scope="col">RUC</th>
                  <th scope="col" className={estilos.num}>
                    Canales
                  </th>
                  <th scope="col">Alta</th>
                  <th scope="col">
                    <span className={estilos.soloLector}>Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {empresas.map((e) => (
                  <tr key={e.id}>
                    <td>
                      <div className={estilos.nombre}>
                        {e.nombre}
                        {e.estado === "SUSPENDIDO" ? <span className={estilos.suspendida}>Suspendida</span> : null}
                      </div>
                      <div className={estilos.slug}>{e.slug}</div>
                    </td>
                    <td className={estilos.mono}>{e.ruc ?? <span className={estilos.sin}>—</span>}</td>
                    <td className={`${estilos.num} ${estilos.mono}`}>{e.cantidad_canales}</td>
                    <td className={estilos.mono}>{formatearFecha(e.creado_en)}</td>
                    <td>
                      <Link href={`/empresas/${e.id}/canales`} className={estilos.secundario}>
                        Canales
                      </Link>{" "}
                      <Link href={`/empresas/${e.id}/bandeja`} className={estilos.secundario}>
                        Bandeja
                      </Link>{" "}
                      <Link href={`/empresas/${e.id}/personas`} className={estilos.secundario}>
                        Dar de alta una persona
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { leerBandeja, leerEmpresas } from "@/lib/operador";
import estilos from "../../empresas.module.css";
import { GenerarEnlace } from "./enlace";
import propios from "./bandeja.module.css";

export const metadata = { title: "Bandeja de la empresa — Conversa" };

/**
 * La bandeja (Chatwoot) de UNA empresa: si su cuenta existe, quiénes son sus ADMIN y, por cada uno que ya está en
 * Chatwoot, el enlace de ingreso (se muestra una vez). La lectura es sólo de la base de Conversa: con Chatwoot caído
 * esta pantalla carga igual; el error aparece recién al pedir un enlace, y sólo ahí.
 *
 * El nombre de la empresa sale de la lista de empresas del operador: un id inventado o ajeno da 404.
 */
export default async function BandejaDeEmpresa({ params }: { params: Promise<{ tenantId: string }> }) {
  const { tenantId } = await params;
  const empresa = (await leerEmpresas()).find((e) => e.id === tenantId);
  if (!empresa) notFound();
  const bandeja = await leerBandeja(empresa.id);

  return (
    <>
      <Link href="/empresas" className={estilos.atras}>
        ← Empresas
      </Link>
      <div className={estilos.encabezado}>
        <div>
          <h1>Bandeja</h1>
          <p className={estilos.sub}>
            de <b>{empresa.nombre}</b>
          </p>
        </div>
      </div>

      {!bandeja.habilitada ? (
        <p className={propios.vacio}>La bandeja no está habilitada en este servidor.</p>
      ) : (
        <>
          <p className={propios.nota} data-cuenta={bandeja.cuenta_creada ? "si" : "no"}>
            {bandeja.cuenta_creada
              ? "La cuenta de la bandeja de esta empresa existe."
              : "La cuenta de la bandeja de esta empresa todavía no se creó: se crea sola cuando la empresa conecta su primer canal."}
          </p>
          {bandeja.administradores.length === 0 ? (
            <p className={propios.vacio}>Esta empresa no tiene administradores.</p>
          ) : (
            <ul className={propios.lista} aria-label="Administradores">
              {bandeja.administradores.map((a) => (
                <li key={a.usuario_id} className={propios.ficha} data-usuario={a.usuario_id}>
                  <div className={propios.cabeza}>
                    <span className={propios.email}>{a.email}</span>
                    <span className={propios.estado} data-en={a.en_chatwoot ? "si" : "no"}>
                      {a.en_chatwoot ? "En la bandeja" : "Sin acceso todavía"}
                    </span>
                  </div>
                  {a.en_chatwoot && bandeja.cuenta_creada ? <GenerarEnlace tenantId={empresa.id} usuarioId={a.usuario_id} email={a.email} /> : null}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}

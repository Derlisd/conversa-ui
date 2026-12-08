import Link from "next/link";
import { notFound } from "next/navigation";
import { ChipCanal } from "@/componentes/chip-canal";
import { formatearFecha } from "@/lib/formato";
import { leerCanales, leerEmpresas, leerPlantillasAviso, leerTablero } from "@/lib/operador";
import estilos from "../../empresas.module.css";
import { esProveedor, esTipo, ETIQUETA_TIPO } from "./campos";
import propios from "./canales.module.css";
import { PlantillasAviso } from "./plantillas-aviso";
import { RenovarCredenciales } from "./renovar";
import { VerifyToken } from "./verify-token";

export const metadata = { title: "Canales de la empresa — Conversa" };

/**
 * Los canales de UNA empresa. Nada de lo que se renderiza acá puede contener una credencial: la
 * API no las devuelve (`CanalPublicoFila` no las lleva) y esta pantalla no las pide. El verify
 * token tampoco: se pide con un botón (`verify-token.tsx`), nunca al cargar.
 *
 * El nombre de la empresa sale de la lista de empresas del operador (no hay endpoint por id): una
 * empresa que no está ahí —un id inventado o ajeno— da 404, nunca otra cosa.
 */
export default async function CanalesDeEmpresa({
  params,
  searchParams,
}: {
  params: Promise<{ tenantId: string }>;
  searchParams: Promise<{ alta?: string }>;
}) {
  const { tenantId } = await params;
  const { alta } = await searchParams;
  const empresa = (await leerEmpresas()).find((e) => e.id === tenantId);
  if (!empresa) notFound();
  const canales = await leerCanales(empresa.id);
  const plantillas = new Map(
    await Promise.all(canales.filter((c) => c.proveedor === "META_CLOUD").map(async (c) => [c.id, await leerPlantillasAviso(empresa.id, c.id)] as const)),
  );
  // Cuál canal falla lo dice el tablero (`canales[].fallando`), el MISMO dato que dibuja el chip roto en "Hoy" y que
  // dispara la alerta "Ver canales": se lee acá, fresco, no se arrastra por la URL (que podría quedar vieja o mentir).
  const delTablero = new Map(((await leerTablero()).find((f) => f.id === empresa.id)?.canales ?? []).map((c) => [c.id, c]));
  const fallando = new Set([...delTablero.values()].filter((c) => c.fallando).map((c) => c.id));
  // El estado de la sesión sale del MISMO tablero que el chip de "Hoy": las dos pantallas dicen lo mismo. Un canal que el
  // tablero no trae (recién creado) no está medido: "no se puede saber", nunca "sano".
  const SIN_MEDIR = { estado: null, en: null, desde: null, rancio: true } as const;

  return (
    <>
      <Link href="/empresas" className={estilos.atras}>
        ← Empresas
      </Link>
      <div className={estilos.encabezado}>
        <div>
          <h1>Canales</h1>
          <p className={estilos.sub}>
            de <b>{empresa.nombre}</b>
          </p>
        </div>
        <Link href={`/empresas/${empresa.id}/canales/nuevo`} className={estilos.primario}>
          Dar de alta un canal
        </Link>
      </div>
      {alta === "1" ? (
        <p role="status" className={`${estilos.aviso} ${estilos.bien}`}>
          Canal dado de alta. Si es de Meta, pedí abajo su verify token para terminar de conectarlo.
        </p>
      ) : null}

      {canales.length === 0 ? (
        <p className={propios.vacio}>Esta empresa todavía no tiene ningún canal.</p>
      ) : (
        <ul className={propios.lista} aria-label="Canales">
          {canales.map((c) => (
            <li key={c.id} className={propios.ficha} data-fallando={fallando.has(c.id) ? "si" : "no"}>
              <div className={propios.cabeza}>
                <h2>{c.proveedor}</h2>
                <span className={propios.tipo}>{esTipo(c.tipo) ? ETIQUETA_TIPO[c.tipo] : c.tipo}</span>
                <ChipCanal tipo={c.tipo} fallando={fallando.has(c.id)} chequeo={delTablero.get(c.id)?.chequeo ?? SIN_MEDIR} />
              </div>
              {fallando.has(c.id) ? (
                <p className={propios.falla}>Este canal tiene mensajes fallidos en las últimas 24 horas.</p>
              ) : null}
              <dl className={propios.datos}>
                <div>
                  <dt>Identificador</dt>
                  <dd className={propios.mono}>{c.identificador}</dd>
                </div>
                <div>
                  <dt>Identificador externo</dt>
                  <dd className={propios.mono}>{c.identificador_externo ?? <span className={estilos.sin}>—</span>}</dd>
                </div>
                <div>
                  <dt>Credenciales</dt>
                  <dd>{c.credencial_modo === "TENANT" ? "De la empresa" : "De la plataforma"}</dd>
                </div>
                <div>
                  <dt>Alta</dt>
                  <dd className={propios.mono}>{formatearFecha(c.creado_en)}</dd>
                </div>
                <div>
                  <dt>Id</dt>
                  <dd className={propios.mono}>{c.id}</dd>
                </div>
              </dl>
              {esProveedor(c.proveedor) ? (
                <div className={propios.acciones}>
                  {c.proveedor === "META_CLOUD" ? <VerifyToken tenantId={empresa.id} canalId={c.id} /> : null}
                  {c.proveedor === "META_CLOUD" ? <PlantillasAviso tenantId={empresa.id} canalId={c.id} iniciales={plantillas.get(c.id) ?? null} /> : null}
                  <RenovarCredenciales tenantId={empresa.id} canalId={c.id} proveedor={c.proveedor} />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

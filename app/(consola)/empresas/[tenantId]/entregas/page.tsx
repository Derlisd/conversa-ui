import Link from "next/link";
import { notFound } from "next/navigation";
import { Hilo, TOPE_INTENTOS } from "@/componentes/hilo";
import { formatearFecha, formatearHoraConSegundos, formatearNumero } from "@/lib/formato";
import { ENTREGAS_POR_PAGINA, leerEmpresas, leerEntregas, type EntregaListada, type EstadoEntrega } from "@/lib/operador";
import estilos from "../../empresas.module.css";
import { textoDeAviso } from "./aviso";
import propios from "./entregas.module.css";
import { ETIQUETA_ESTADO, ETIQUETA_EVENTO, ETIQUETA_FILTRO, FILTROS, filtroValido } from "./filtro";
import { prepararLote } from "./lote";
import { ReintentarLote, ReintentarUna } from "./reintentar";

/**
 * Lo que la columna de la izquierda dice de los intentos. Con registros, los que el hilo dibuja (`50+` si hay
 * tantos como el tope de la API): el contador `intentos` de la fila se reinicia en cada reintento a mano, y
 * al lado de un hilo de siete nodos un "2 intentos" se leería como un error. Sin registros, el contador.
 */
function resumenDeIntentos(f: EntregaListada): string {
  const n = f.intentos_detalle.length;
  if (n === 0) return `${f.intentos} contados, sin registro`;
  const cifra = n >= TOPE_INTENTOS ? `${n}+` : String(n);
  return `${cifra} ${n === 1 ? "intento" : "intentos"}`;
}

export const metadata = { title: "Entregas de la empresa — Conversa" };

/**
 * Las entregas de webhooks salientes de UNA empresa, cada una con su hilo: la línea de tiempo de sus
 * intentos. Por defecto las RENDIDAS (a lo que lleva la alerta de "Hoy"), con filtro por estado.
 *
 * El nombre de la empresa sale de la lista de empresas del operador (no hay endpoint por id): una empresa
 * que no está ahí —un id inventado o ajeno— da 404, nunca otra cosa.
 *
 * El `payload` de cada entrega (mensajes y teléfonos de clientes finales) llega de la API y NO se muestra.
 */
export default async function EntregasDeEmpresa({
  params,
  searchParams,
}: {
  params: Promise<{ tenantId: string }>;
  searchParams: Promise<{ estado?: string; pagina?: string; r?: string }>;
}) {
  const { tenantId } = await params;
  const { estado, pagina: paginaCruda, r } = await searchParams;
  const empresa = (await leerEmpresas()).find((e) => e.id === tenantId);
  if (!empresa) notFound();

  const filtro = filtroValido(estado) ?? "RENDIDA";
  const pagina = /^\d{1,5}$/.test(paginaCruda ?? "") && Number(paginaCruda) >= 1 ? Number(paginaCruda) : 1;
  const { filas, total } = await leerEntregas(empresa.id, { estado: filtro === "todas" ? undefined : (filtro as EstadoEntrega), pagina });
  const aviso = textoDeAviso(r);

  // El lote lleva los ids de las RENDIDAS que esta página muestra (la API ignora lo demás, pero no se promete de más).
  const lote = prepararLote(filas.filter((f) => f.estado === "RENDIDA").map((f) => f.id));
  const desde = (pagina - 1) * ENTREGAS_POR_PAGINA + 1;
  const hasta = desde + filas.length - 1;
  const hayMas = total > hasta;
  const href = (f: string, p = 1) => `/empresas/${empresa.id}/entregas?estado=${f}${p > 1 ? `&pagina=${p}` : ""}`;

  return (
    <>
      <Link href="/empresas" className={estilos.atras}>
        ← Empresas
      </Link>
      <div className={estilos.encabezado}>
        <div>
          <h1>Entregas</h1>
          <p className={estilos.sub}>
            de <b>{empresa.nombre}</b> · cada hilo es el tiempo real entre intentos
          </p>
        </div>
        {lote.enviar.length > 0 ? <ReintentarLote tenantId={empresa.id} ids={lote.enviar} omitidas={lote.omitidas} fueraDePagina={filtro === "RENDIDA" ? total - filas.length : 0} filtro={filtro} /> : null}
      </div>

      {aviso ? (
        <p role="status" className={`${estilos.aviso} ${estilos.bien}`}>
          {aviso}
        </p>
      ) : null}

      <nav aria-label="Filtrar por estado" className={propios.filtros}>
        {FILTROS.map((f) => (
          <Link key={f} href={href(f)} aria-current={f === filtro ? "page" : undefined} className={f === filtro ? `${propios.filtro} ${propios.activo}` : propios.filtro}>
            {ETIQUETA_FILTRO[f]}
          </Link>
        ))}
      </nav>

      {filas.length === 0 ? (
        <p className={propios.vacio} role="status">
          {total > 0
            ? "No hay entregas en esta página."
            : filtro === "RENDIDA"
              ? "Ninguna entrega se rindió. Los webhooks de esta empresa están recibiendo sus avisos."
              : filtro === "todas"
                ? "Esta empresa todavía no tiene ninguna entrega."
                : `No hay entregas ${ETIQUETA_FILTRO[filtro].toLowerCase()}.`}
        </p>
      ) : (
        <section className={propios.caja} aria-label="Entregas">
          <p className={propios.cuenta}>
            {total > filas.length ? `Mostrando ${formatearNumero(desde)}–${formatearNumero(hasta)} de ${formatearNumero(total)}.` : `${formatearNumero(total)} ${total === 1 ? "entrega" : "entregas"}.`}
          </p>
          <ul className={propios.lista}>
            {filas.map((f) => {
              const recibida = new Date(f.creado_en);
              return (
                <li key={f.id} className={propios.fila} data-entrega={f.id}>
                  <div className={propios.quien}>
                    <div className={propios.n}>{ETIQUETA_EVENTO[f.evento] ?? "Evento"}</div>
                    <div className={propios.q}>
                      {formatearFecha(f.creado_en)} · {formatearHoraConSegundos(recibida)}
                    </div>
                    <div className={propios.q}>
                      <span className={propios.estado} data-estado={f.estado}>
                        {ETIQUETA_ESTADO[f.estado]}
                      </span>{" "}
                      · {resumenDeIntentos(f)}
                    </div>
                    <div className={propios.q}>{f.id.slice(0, 8)}</div>
                  </div>
                  <Hilo intentos={f.intentos_detalle} creadoEn={f.creado_en} estado={f.estado} contados={f.intentos} ultimoError={f.ultimo_error} />
                  <div className={propios.accion}>{f.estado === "RENDIDA" ? <ReintentarUna tenantId={empresa.id} entregaId={f.id} filtro={filtro} /> : null}</div>
                </li>
              );
            })}
          </ul>
          <p className={propios.nota}>
            Cada punto es el <b>cierre</b> de un intento, medido desde que se recibió el evento: incluye lo que tardó el destino en contestar. La separación es tiempo real, no un dibujo parejo.
          </p>
          {pagina > 1 || hayMas ? (
            <nav aria-label="Páginas" className={propios.paginas}>
              {pagina > 1 ? <Link href={href(filtro, pagina - 1)}>← Anteriores</Link> : <span />}
              {hayMas ? <Link href={href(filtro, pagina + 1)}>Siguientes →</Link> : null}
            </nav>
          ) : null}
        </section>
      )}
    </>
  );
}

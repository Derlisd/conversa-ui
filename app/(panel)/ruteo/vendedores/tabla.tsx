"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";
import { Users } from "lucide-react";
import { BarraListado, BotonEnviar, Button, DataTable, DialogoConfirmar, EmptyState, Etiqueta, Nota, type Columna } from "@/components/ui";
import { TextoDeError } from "@/componentes/aviso-de-accion";
import { conservarLoEscrito } from "@/componentes/conservar-lo-escrito";
import { useListado } from "@/componentes/usar-listado";
import type { EstadoAccion } from "@/lib/formulario";
import { hayBusqueda, type Consulta } from "@/lib/listado";
import type { EstadoVinculo, FilaVendedor, PersonaOpcion, Vinculos } from "@/lib/ruteo-tipos";
import { useAccionDeLaPersona, usePersona } from "../../persona";
import { Seleccion } from "../campos";
import { SelectorPersona } from "../selector-persona";
import { confirmarSugeridasAction, darAccesoAction, desvincularAction, enviarAccesoAction, vincularAction, type EstadoConfirmar } from "./acciones";
import { CONFIG_VENDEDORES, ESTADOS_VENDEDOR, ETIQUETA_ESTADO_FILTRO, RUTA_VENDEDORES } from "./consulta";

const ESTADO: Record<EstadoVinculo, { texto: string; tono: "ok" | "warn" | "bad" | "neutro" }> = {
  vinculado: { texto: "Vinculado", tono: "ok" },
  sugerido: { texto: "Con sugerencia", tono: "warn" },
  roto: { texto: "Vínculo roto", tono: "bad" },
  sin_vincular: { texto: "Sin vincular", tono: "neutro" },
};

/** La persona que el selector trae marcada: el vínculo actual o, si no hay, la sugerencia (el botón dice «Confirmar»). */
export const personaInicial = (f: FilaVendedor): string => f.vinculo?.usuario_id ?? f.sugerencia?.usuario_id ?? "";

/** Un formulario por fila: persona, respaldo y botón. Una fila con sugerencia llega con la persona sugerida preseleccionada. */
export function FormularioVinculo({ fila, personas, totalPersonas = personas.length, accion = vincularAction }: { fila: FilaVendedor; personas: PersonaOpcion[]; totalPersonas?: number; accion?: typeof vincularAction }) {
  const [estado, enviar] = useActionState<EstadoAccion, FormData>(useAccionDeLaPersona(accion, fila.vendedor_ref), {});
  const sugerido = fila.estado === "sugerido";
  const idPersona = `persona-${fila.vendedor_ref}`;
  return (
    <form action={enviar} {...conservarLoEscrito(estado.recargar)} className="flex min-w-56 flex-col gap-1.5 whitespace-normal">
      {estado.error ? <Nota tono="bad"><TextoDeError estado={estado} /></Nota> : null}
      {estado.hecho ? (
        <div role="status" className="text-xs text-ok-ink">
          {estado.hecho}
        </div>
      ) : null}
      {fila.vinculo?.politica ? <input type="hidden" name="politica" value={fila.vinculo.politica} /> : null}
      {fila.vinculo?.respaldo_equipo_id ? <input type="hidden" name="respaldo_equipo_id" value={fila.vinculo.respaldo_equipo_id} /> : null}
      <SelectorPersona id={idPersona} etiqueta={`Persona que atiende a ${fila.nombre}`} name="usuario_id" valor={personaInicial(fila)} nombreActual={fila.vinculo?.usuario_email ?? fila.sugerencia?.email} personas={personas} total={totalPersonas} vacio="Elegir persona…" className="h-9" />
      <SelectorPersona id={`${idPersona}-respaldo`} etiqueta={`Respaldo de ${fila.nombre}`} name="respaldo_usuario_id" valor={fila.vinculo?.respaldo_usuario_id ?? ""} nombreActual="Su respaldo actual" personas={personas} total={totalPersonas} vacio="Sin respaldo" prefijo="Respaldo: " className="h-9" />
      <div className="flex justify-start">
        <BotonEnviar enCurso="Guardando…" className="h-8 px-3 text-xs">
          {sugerido ? "Confirmar" : fila.vinculo ? "Guardar" : "Vincular"}
        </BotonEnviar>
      </div>
    </form>
  );
}

/**
 * El acceso de la persona de la fila (vinculada o sugerida) a la bandeja. Sin acceso: etiqueta, aviso y «Dar acceso». Con acceso:
 * «Enviar acceso por correo» (Chatwoot le manda el correo para fijar su contraseña). Tras dar el acceso se sugiere enviarlo.
 */
export function AvisoSinAcceso({ fila, accion = darAccesoAction, enviar = enviarAccesoAction }: { fila: FilaVendedor; accion?: typeof darAccesoAction; enviar?: typeof enviarAccesoAction }) {
  const dibujadaPara = usePersona();
  const persona = fila.vinculo ? { id: fila.vinculo.usuario_id, email: fila.vinculo.usuario_email, acceso: fila.vinculo.chatwoot_acceso } : fila.sugerencia ? { id: fila.sugerencia.usuario_id, email: fila.sugerencia.email, acceso: fila.sugerencia.chatwoot_acceso } : null;
  const [dado, setDado] = useState(false);
  const [paso, setPaso] = useState<"dar" | "enviar" | null>(null);
  const [error, setError] = useState<EstadoAccion>({});
  const [mensaje, setMensaje] = useState<string | undefined>();
  const [enviando, iniciar] = useTransition();
  if (!persona || (persona.acceso !== "sin_acceso" && persona.acceso !== "con_acceso" && !dado)) return null;
  const sinAcceso = persona.acceso === "sin_acceso" && !dado;
  const abrir = (p: "dar" | "enviar") => { setError({}); setMensaje(undefined); setPaso(p); };
  const confirmar = () =>
    iniciar(async () => {
      const r = paso === "dar" ? await accion(dibujadaPara, persona.id) : await enviar(dibujadaPara, persona.id);
      if (r.error) return setError(r);
      setMensaje(r.hecho);
      if (paso === "dar") setDado(true);
      setPaso(null);
    });
  return (
    <div className="flex flex-col items-start gap-1.5 whitespace-normal">
      {mensaje ? (
        <div role="status" className="text-xs text-ok-ink">
          {mensaje}
        </div>
      ) : null}
      {sinAcceso ? (
        <>
          <Etiqueta tono="warn">Sin acceso a la bandeja</Etiqueta>
          <span className="text-xs text-muted-foreground">Sin acceso a la bandeja, este vendedor no puede recibir conversaciones.</span>
          <Button type="button" variant="outline" size="sm" aria-label={`Dar acceso a la bandeja a ${persona.email}`} onClick={() => abrir("dar")}>
            Dar acceso
          </Button>
        </>
      ) : (
        <Button type="button" variant="outline" size="sm" aria-label={`Enviar acceso por correo a ${persona.email}`} onClick={() => abrir("enviar")}>
          Enviar acceso por correo
        </Button>
      )}
      <DialogoConfirmar
        abierto={paso !== null}
        titulo={paso === "dar" ? "Dar acceso a la bandeja" : "Enviar acceso por correo"}
        mensaje={paso === "dar" ? `${persona.email} va a poder entrar a la bandeja de Chatwoot de tu empresa y recibir las conversaciones de sus clientes. Después le vas a poder enviar el correo para que fije su contraseña.` : `Chatwoot le manda a ${persona.email} un correo para que fije su contraseña y entre a la bandeja.`}
        textoConfirmar={paso === "dar" ? "Dar acceso" : "Enviar correo"}
        textoEnviando={paso === "dar" ? "Dando acceso…" : "Enviando…"}
        enviando={enviando}
        error={error.error && <TextoDeError estado={error} />}
        confirmarBloqueado={error.recargar}
        onCerrar={() => setPaso(null)}
        onConfirmar={confirmar}
      />
    </div>
  );
}

function BotonConfirmarTodas({ cantidad }: { cantidad: number }) {
  const persona = usePersona();
  const [resultado, setResultado] = useState<EstadoConfirmar>({});
  const [pidiendo, setPidiendo] = useState(false);
  const [enviando, iniciar] = useTransition();
  return (
    <div className="flex flex-col gap-2">
      {resultado.error ? <Nota tono="bad"><TextoDeError estado={resultado} /></Nota> : null}
      {resultado.hecho ? (
        <div role="status">
          <Nota tono={resultado.detalle?.some((d) => d.estado === "fallido") ? "warn" : "ok"}>
            {resultado.hecho}
            {resultado.detalle?.length ? (
              <ul>
                {resultado.detalle.map((d) => (
                  <li key={d.vendedor_ref}>{`${d.nombre}: ${d.estado === "fallido" ? "no se pudo" : "omitido"}${d.motivo ? ` (${d.motivo})` : ""}`}</li>
                ))}
              </ul>
            ) : null}
          </Nota>
        </div>
      ) : null}
      <div>
        <Button type="button" variant="outline" disabled={enviando} onClick={() => setPidiendo(true)}>
          {enviando ? "Confirmando…" : `Confirmar todas las sugeridas (${cantidad})`}
        </Button>
      </div>
      <DialogoConfirmar
        abierto={pidiendo}
        titulo="Confirmar todas las sugeridas"
        mensaje={`Vas a vincular ${cantidad} ${cantidad === 1 ? "vendedor" : "vendedores"} con la persona sugerida por su email. Cada persona empieza a recibir las conversaciones de los clientes de su vendedor. Podés cambiar o quitar cada vínculo después.`}
        textoConfirmar={`Confirmar ${cantidad}`}
        textoEnviando="Confirmando…"
        enviando={enviando}
        onCerrar={() => setPidiendo(false)}
        onConfirmar={() => iniciar(async () => { setResultado(await confirmarSugeridasAction(persona)); setPidiendo(false); })}
      />
    </div>
  );
}

export function TablaVendedores({ lectura, consulta, personas, totalPersonas }: { lectura: Vinculos; consulta: Consulta; personas: PersonaOpcion[]; totalPersonas: number }) {
  const router = useRouter();
  const persona = usePersona();
  const lista = useListado({ ruta: RUTA_VENDEDORES, consulta, total: lectura.total, config: CONFIG_VENDEDORES });
  const [quitando, setQuitando] = useState<FilaVendedor | null>(null);
  const [errorQuitar, setErrorQuitar] = useState<EstadoAccion>({});
  const [enviando, iniciar] = useTransition();
  const { resumen } = lectura;

  const columnas: Columna<FilaVendedor>[] = [
    {
      id: "vendedor",
      encabezado: "Vendedor",
      prioridad: 1,
      ocultable: false,
      celda: (f) => (
        <div className="flex flex-col gap-0.5 whitespace-normal">
          <span className="font-semibold text-ink">{f.nombre}</span>
          {f.email ? <span className="text-xs break-all text-muted-foreground">{f.email}</span> : null}
          {!f.activo ? <Etiqueta tono="warn">Tu sistema de gestión ya no lo lista</Etiqueta> : null}
          {f.clientes_con_telefono !== null ? <span className="text-xs text-muted-foreground">{`${f.clientes_con_telefono} clientes con teléfono`}</span> : null}
        </div>
      ),
    },
    {
      id: "estado",
      encabezado: "Estado",
      prioridad: 1,
      celda: (f) => <Etiqueta tono={ESTADO[f.estado].tono}>{ESTADO[f.estado].texto}</Etiqueta>,
    },
    {
      id: "codigo",
      encabezado: "Código",
      prioridad: 2,
      celda: (f) => (f.vinculo ? <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">{f.vinculo.codigo}</code> : <span className="text-muted-foreground">—</span>),
    },
    {
      id: "persona",
      encabezado: "Persona que lo atiende",
      prioridad: 1,
      ocultable: false,
      celda: (f) => (
        <div className="flex flex-col gap-1.5">
          {f.estado === "sugerido" && f.sugerencia ? <span className="text-xs text-muted-foreground whitespace-normal">{`Sugerida por el email: ${f.sugerencia.email}`}</span> : null}
          <AvisoSinAcceso fila={f} />
          <FormularioVinculo fila={f} personas={personas} totalPersonas={totalPersonas} />
          {f.estado === "sin_vincular" ? (
            <Link href={`/equipo?email=${encodeURIComponent(f.email ?? "")}`} className="text-xs font-medium text-primary underline-offset-4 hover:underline">
              Invitar a esta persona al equipo
            </Link>
          ) : null}
        </div>
      ),
    },
    {
      id: "acciones",
      encabezado: <span className="sr-only">Acciones</span>,
      prioridad: 1,
      ocultable: false,
      celda: (f) =>
        f.vinculo ? (
          <div className="flex justify-end">
            <Button type="button" variant="outline" size="sm" aria-label={`Quitar el vínculo de ${f.nombre}`} onClick={() => { setErrorQuitar({}); setQuitando(f); }}>
              Quitar vínculo
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {lectura.aviso ? <Nota tono="warn">{lectura.aviso}</Nota> : null}
      {lectura.advertencias.map((a) => (
        <Nota key={a} tono="warn">
          {a}
        </Nota>
      ))}
      {resumen.sin_persona > 0 ? (
        <Nota tono="warn">{`${resumen.sin_persona} ${resumen.sin_persona === 1 ? "vendedor no tiene" : "vendedores no tienen"} una persona vinculada: sus clientes no llegan a nadie en particular.`}</Nota>
      ) : null}
      {resumen.rotos > 0 ? <Nota tono="bad">{`${resumen.rotos} ${resumen.rotos === 1 ? "vínculo está roto" : "vínculos están rotos"} (la persona ya no está en la empresa o no tiene bandeja). Elegí otra persona.`}</Nota> : null}
      <p className="text-sm text-muted-foreground">{`${resumen.vinculados} de ${resumen.vendedores} vendedores vinculados.`}</p>
      {resumen.sugeridas > 0 ? <BotonConfirmarTodas cantidad={resumen.sugeridas} /> : null}
      <DataTable
        etiqueta="Vendedores"
        columnas={columnas}
        datos={lectura.items}
        getFilaId={(f) => f.vendedor_ref}
        menuColumnas={false}
        cargando={lista.pendiente}
        total={lectura.total}
        barra={
          <BarraListado
            busqueda={lista.busqueda("Buscar por nombre o email", "Buscar vendedores")}
            filtrosSinJs={[{ nombre: "estado", etiqueta: "Estado", valor: consulta.filtros.estado, opciones: [{ valor: "", etiqueta: "Todos" }, ...ESTADOS_VENDEDOR.map((e) => ({ valor: e, etiqueta: ETIQUETA_ESTADO_FILTRO[e] }))] }]}
            filtros={
              <Seleccion aria-label="Estado" value={consulta.filtros.estado ?? ""} onChange={(e) => lista.ir({ filtros: { estado: e.target.value } })}>
                <option value="">Todos</option>
                {ESTADOS_VENDEDOR.map((e) => (
                  <option key={e} value={e}>
                    {ETIQUETA_ESTADO_FILTRO[e]}
                  </option>
                ))}
              </Seleccion>
            }
            filtrosActivos={consulta.filtros.estado ? 1 : 0}
            onLimpiar={() => router.push(RUTA_VENDEDORES)}
            conteo={`${lectura.total} ${lectura.total === 1 ? "vendedor" : "vendedores"}`}
          />
        }
        paginacion={lista.paginacion}
        filasPorPagina={lista.filasPorPagina}
        vacio={
          hayBusqueda(consulta) ? (
            <EmptyState icono={<Users className="size-5" aria-hidden />} titulo="Ningún vendedor coincide con la búsqueda." accion={{ etiqueta: "Limpiar la búsqueda", onClick: () => router.push(RUTA_VENDEDORES) }} />
          ) : (
            <EmptyState icono={<Users className="size-5" aria-hidden />} titulo="Tu sistema de gestión todavía no informa vendedores." />
          )
        }
      />
      <DialogoConfirmar
        abierto={quitando !== null}
        titulo="Quitar el vínculo"
        mensaje={quitando ? `Las conversaciones de los clientes de ${quitando.nombre} dejan de ir a ${quitando.vinculo?.usuario_email ?? "su persona"} por este vendedor. Si lo volvés a vincular, conserva el mismo código de migración.` : ""}
        textoConfirmar="Quitar el vínculo"
        textoEnviando="Quitando…"
        destructivo
        enviando={enviando}
        error={errorQuitar.error && <TextoDeError estado={errorQuitar} />}
        confirmarBloqueado={errorQuitar.recargar}
        onCerrar={() => setQuitando(null)}
        onConfirmar={() => {
          if (!quitando) return;
          const ref = quitando.vendedor_ref;
          iniciar(async () => {
            const r = await desvincularAction(persona, ref);
            if (r.error) setErrorQuitar(r);
            else setQuitando(null);
          });
        }}
      />
    </div>
  );
}

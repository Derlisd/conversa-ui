"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useRef, useState, useTransition } from "react";
import { Users } from "lucide-react";
import {
  BarraListado,
  BotonEnviar,
  Button,
  CajaSecreto,
  Campo,
  CLASES_TONO,
  DataTable,
  DialogoConfirmar,
  EmptyState,
  Etiqueta,
  Input,
  MenuAcciones,
  Nota,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  cn,
  useAlOcultarse,
  useHidratado,
  type Columna,
} from "@/components/ui";
import { TextoDeError } from "@/componentes/aviso-de-accion";
import type { ConsultaDePersonas } from "@/lib/panel";
import type { EstadoAccion } from "@/lib/formulario";
import { ConfirmarSinJs } from "../confirmar-sin-js";
import { useAccionDeLaPersona, usePersona } from "../persona";
import { useConfirmarFila } from "../useConfirmarFila";
import { cambiarRolAction, quitarPersonaAction, restablecerContrasenaAction } from "./acciones";
import { ROLES, TAMANIOS, etiquetaDeRol, urlDeEquipo } from "./consulta";

/** Lo que la tabla pinta de una persona, ya formateado (ver `page.tsx`): la respuesta de la API no entera. */
export type FilaPersona = {
  id: string;
  email: string;
  rol: "ADMIN" | "AGENTE";
  alta: string;
  ultimoIngreso: string;
  bloqueada: boolean;
  /** Es la persona que tiene la sesión: no se le ofrece restablecerse la contraseña. */
  propia: boolean;
};

const rolOpuesto = (rol: FilaPersona["rol"]) => (rol === "ADMIN" ? "AGENTE" : "ADMIN");
const CONSECUENCIA_QUITAR = "La persona deja de poder entrar a tu empresa en el acto. Su cuenta y sus otras empresas no se tocan; podés volver a invitarla.";
const CONSECUENCIA_CLAVE = "Se genera una contraseña nueva, la actual deja de servir y se cierran las sesiones que tenga abiertas en Novasis Conecta (la de la bandeja de Chatwoot no se cierra). Te la mostramos una sola vez: pasásela a la persona.";

/** El resultado de una acción, dicho en una región viva que recibe el foco (la fila puede desaparecer). */
function Resultado({ region, resultado }: { region: (el: HTMLDivElement | null) => void; resultado: string | null }) {
  if (!resultado) return null;
  return (
    <div
      ref={region}
      role="status"
      tabIndex={-1}
      className={cn("rounded-xl px-3 py-2.5 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-primary/40", CLASES_TONO.ok)}
    >
      {resultado}
    </div>
  );
}

/** Cambiar el rol ANTES de hidratar: un POST real a la Server Action, con el rol de destino ya escrito en un campo oculto. */
function CambiarRolSinJs({ fila }: { fila: FilaPersona }) {
  const destino = rolOpuesto(fila.rol);
  const [estado, enviar] = useActionState<EstadoAccion, FormData>(useAccionDeLaPersona(cambiarRolAction, fila.id), {});
  return (
    <details className="text-left whitespace-normal">
      <summary className="cursor-pointer text-sm font-medium text-ink">Cambiar rol</summary>
      <form action={enviar} className="mt-2 flex flex-col items-start gap-2">
        {estado.error ? <Nota tono="bad"><TextoDeError estado={estado} /></Nota> : null}
        <input type="hidden" name="rol" value={destino} />
        <p className="text-xs text-muted-foreground">Pasa a ser {etiquetaDeRol(destino)}.</p>
        <BotonEnviar enCurso="Cambiando…">Sí, cambiar el rol</BotonEnviar>
      </form>
    </details>
  );
}

/** Sin JavaScript los controles de la barra y del pie son enlaces y un formulario GET: la URL manda. */
function BarraSinJs({ consulta }: { consulta: ConsultaDePersonas }) {
  return (
    <form action="/equipo" method="get" className="flex flex-wrap items-end gap-2">
      <Campo etiqueta="Buscar personas" id="equipo-q">
        <Input name="q" defaultValue={consulta.q} placeholder="Buscar por email" autoComplete="off" />
      </Campo>
      <Campo etiqueta="Rol" id="equipo-rol">
        <select name="rol" defaultValue={consulta.rol} className="h-9 rounded-lg border border-line bg-surface px-2 text-sm text-ink">
          <option value="">Todos</option>
          {ROLES.map((r) => (
            <option key={r.valor} value={r.valor}>
              {r.etiqueta}
            </option>
          ))}
        </select>
      </Campo>
      {consulta.tamanio !== TAMANIOS[0] ? <input type="hidden" name="tamanio" value={consulta.tamanio} /> : null}
      <Button type="submit" variant="outline">
        Buscar
      </Button>
    </form>
  );
}

function PaginadoSinJs({ consulta, totalPaginas }: { consulta: ConsultaDePersonas; totalPaginas: number }) {
  if (totalPaginas <= 1) return null;
  return (
    <nav aria-label="Páginas" className="flex items-center gap-2 text-sm">
      {consulta.pagina > 1 ? (
        <Link href={urlDeEquipo({ ...consulta, pagina: consulta.pagina - 1 })} className="underline">
          Anterior
        </Link>
      ) : null}
      <span className="text-muted-foreground tabular-nums">{`Página ${consulta.pagina} de ${totalPaginas}`}</span>
      {consulta.pagina < totalPaginas ? (
        <Link href={urlDeEquipo({ ...consulta, pagina: consulta.pagina + 1 })} className="underline">
          Siguiente
        </Link>
      ) : null}
    </nav>
  );
}

/**
 * El equipo de la empresa. El estado del listado (búsqueda, rol, página, tamaño) vive en la URL: cada cambio la reemplaza y el servidor
 * relee. La búsqueda espera 300 ms de calma. Las acciones sobre una fila van detrás de `DialogoConfirmar` que NOMBRA la consecuencia; antes de
 * hidratar, cada fila ofrece su formulario real (`<details>`), y la barra y el paginado son un GET y enlaces.
 *
 * La contraseña nueva (restablecer) se muestra UNA vez en `CajaSecreto`; sale al ocultarse la pantalla (`useAlOcultarse`).
 */
export function TablaEquipo({ filas, total, consulta }: { filas: FilaPersona[]; total: number; consulta: ConsultaDePersonas }) {
  const router = useRouter();
  const persona = usePersona();
  const hidratado = useHidratado();
  const [navegando, navegar] = useTransition();
  const [texto, setTexto] = useState(consulta.q);
  const [qVista, setQVista] = useState(consulta.q);
  if (consulta.q !== qVista) {
    // «Atrás»/«Adelante» cambió la URL por fuera del cuadro: se vuelve a alinear lo escrito.
    setQVista(consulta.q);
    setTexto(consulta.q);
  }
  const demora = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [secreto, setSecreto] = useState<{ email: string; password: string } | null>(null);
  useAlOcultarse(() => setSecreto(null));

  const ir = (parcial: Partial<ConsultaDePersonas>) => navegar(() => router.replace(urlDeEquipo({ ...consulta, ...parcial }), { scroll: false }));
  const buscar = (v: string) => {
    setTexto(v);
    clearTimeout(demora.current);
    demora.current = setTimeout(() => ir({ q: v.trim(), pagina: 1 }), 300);
  };

  const porId = (id: string) => filas.find((f) => f.id === id);
  const quitar = useConfirmarFila<FilaPersona>(quitarPersonaAction, "Quitaste a la persona.");
  const rol = useConfirmarFila<FilaPersona>((persona, id) => {
    const f = porId(id);
    const datos = new FormData();
    datos.set("rol", f ? rolOpuesto(f.rol) : "");
    return cambiarRolAction(persona, id, {}, datos);
  }, "Cambiaste el rol.");
  const clave = useConfirmarFila<FilaPersona>(async (persona, id) => {
    const r = await restablecerContrasenaAction(persona, id);
    if (r.password) setSecreto({ email: porId(id)?.email ?? "la persona", password: r.password });
    return r.error ? { error: r.error, recargar: r.recargar } : { hecho: r.hecho };
  }, "Restablecimos la contraseña.");

  const totalPaginas = Math.max(1, Math.ceil(total / consulta.tamanio));
  const hayFiltro = consulta.q !== "" || consulta.rol !== "";
  const columnas: Columna<FilaPersona>[] = [
    {
      id: "email",
      encabezado: "Persona",
      prioridad: 1,
      ocultable: false,
      celda: (f) => (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium break-all whitespace-normal">{f.email}</span>
          {f.bloqueada ? <Etiqueta tono="warn">Bloqueada</Etiqueta> : null}
        </div>
      ),
    },
    { id: "rol", encabezado: "Rol", prioridad: 1, celda: (f) => <Etiqueta tono={f.rol === "ADMIN" ? "info" : "ok"}>{etiquetaDeRol(f.rol)}</Etiqueta> },
    { id: "alta", encabezado: "Alta", prioridad: 3, celda: (f) => <span className="font-mono whitespace-nowrap text-[12.5px]">{f.alta}</span> },
    { id: "ultimo", encabezado: "Último ingreso", prioridad: 2, celda: (f) => <span className="font-mono text-[12.5px]">{f.ultimoIngreso}</span> },
    {
      id: "acciones",
      encabezado: <span className="sr-only">Acciones</span>,
      prioridad: 1,
      ocultable: false,
      celda: (f) =>
        hidratado ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button type="button" variant="outline" size="sm" aria-label={`Cambiar el rol de ${f.email}`} onClick={() => rol.abrir(f)}>
              Cambiar rol
            </Button>
            <MenuAcciones
              contexto={f.email}
              acciones={[
                // La propia contraseña no se restablece desde acá: se le pasaría a sí misma una clave nueva y se le cerrarían las sesiones.
                ...(f.propia ? [] : [{ id: "clave", etiqueta: "Restablecer contraseña" }]),
                { id: "quitar", etiqueta: "Quitar", destructiva: true },
              ]}
              alElegir={(id) => (id === "clave" ? clave.abrir(f) : quitar.abrir(f))}
            />
          </div>
        ) : (
          <div className="flex flex-col items-start gap-2">
            <CambiarRolSinJs fila={f} />
            <ConfirmarSinJs etiqueta="Quitar" consecuencia={CONSECUENCIA_QUITAR} confirmar="Sí, quitar" enCurso="Quitando…" accion={quitarPersonaAction.bind(null, persona, f.id)} />
          </div>
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-3">
      {secreto ? (
        <CajaSecreto
          titulo={`Contraseña nueva de ${secreto.email}`}
          aviso="Pasásela a la persona ahora: es la única vez que se muestra y la anterior ya no sirve."
          valor={secreto.password}
          etiquetaValor="Contraseña nueva"
          alCerrar={() => setSecreto(null)}
        />
      ) : null}
      <Resultado region={rol.region} resultado={rol.resultado} />
      <Resultado region={clave.region} resultado={clave.resultado} />
      <Resultado region={quitar.region} resultado={quitar.resultado} />
      <DataTable
        etiqueta="Equipo"
        columnas={columnas}
        datos={filas}
        getFilaId={(f) => f.id}
        menuColumnas={false}
        cargando={navegando}
        total={total}
        barra={
          hidratado ? (
            <BarraListado
              busqueda={{ valor: texto, onCambiar: buscar, placeholder: "Buscar por email", etiqueta: "Buscar personas" }}
              filtros={
                <Campo etiqueta="Rol">
                  <Select value={consulta.rol || "todos"} onValueChange={(v) => ir({ rol: v === "todos" ? "" : (v as "ADMIN" | "AGENTE"), pagina: 1 })}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todos">Todos</SelectItem>
                      {ROLES.map((r) => (
                        <SelectItem key={r.valor} value={r.valor}>
                          {r.etiqueta}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Campo>
              }
              filtrosActivos={consulta.rol ? 1 : 0}
              onLimpiar={() => ir({ rol: "", pagina: 1 })}
              conteo={`${total} ${total === 1 ? "persona" : "personas"}`}
            />
          ) : (
            <BarraSinJs consulta={consulta} />
          )
        }
        paginacion={{ pagina: consulta.pagina, totalPaginas, onCambiar: (pagina) => ir({ pagina }) }}
        filasPorPagina={{ valor: consulta.tamanio, opciones: [...TAMANIOS], alCambiar: (tamanio) => ir({ tamanio, pagina: 1 }) }}
        vacio={
          total > 0 ? (
            <EmptyState
              icono={<Users className="size-5" aria-hidden />}
              titulo="Esta página está vacía."
              descripcion="Te pasaste del final de la lista: volvé a la primera página."
              accion={{ etiqueta: "Ir a la primera página", onClick: () => (hidratado ? ir({ pagina: 1 }) : undefined) }}
            />
          ) : hayFiltro ? (
            <EmptyState
              icono={<Users className="size-5" aria-hidden />}
              titulo="Ninguna persona coincide con la búsqueda."
              descripcion="Probá con otro email o limpiá el filtro de rol."
              accion={{ etiqueta: "Limpiar búsqueda y filtros", onClick: () => (hidratado ? router.replace("/equipo") : undefined) }}
            />
          ) : (
            <EmptyState icono={<Users className="size-5" aria-hidden />} titulo="Todavía no hay personas en tu empresa." descripcion="Invitá a la primera con el formulario de abajo." />
          )
        }
      />
      {!hidratado ? <PaginadoSinJs consulta={consulta} totalPaginas={totalPaginas} /> : null}
      {quitar.fila ? (
        <DialogoConfirmar
          key={quitar.fila.id}
          abierto={quitar.abierto}
          destructivo
          titulo={`Quitar a ${quitar.fila.email}`}
          mensaje={CONSECUENCIA_QUITAR}
          textoConfirmar="Sí, quitar"
          textoEnviando="Quitando…"
          enviando={quitar.enviando}
          error={quitar.error}
          confirmarBloqueado={quitar.bloqueado}
          onConfirmar={quitar.confirmar}
          onCerrar={quitar.cerrar}
          alCerrarFoco={quitar.alCerrarFoco}
        />
      ) : null}
      {rol.fila ? (
        <DialogoConfirmar
          key={rol.fila.id}
          abierto={rol.abierto}
          titulo={`Cambiar el rol de ${rol.fila.email}`}
          mensaje={`Pasa de ${etiquetaDeRol(rol.fila.rol)} a ${etiquetaDeRol(rolOpuesto(rol.fila.rol))}. Vale desde su próximo movimiento en el panel y en Chatwoot.`}
          textoConfirmar={`Sí, pasar a ${etiquetaDeRol(rolOpuesto(rol.fila.rol))}`}
          textoEnviando="Cambiando…"
          enviando={rol.enviando}
          error={rol.error}
          confirmarBloqueado={rol.bloqueado}
          onConfirmar={rol.confirmar}
          onCerrar={rol.cerrar}
          alCerrarFoco={rol.alCerrarFoco}
        />
      ) : null}
      {clave.fila ? (
        <DialogoConfirmar
          key={clave.fila.id}
          abierto={clave.abierto}
          destructivo
          titulo={`Restablecer la contraseña de ${clave.fila.email}`}
          mensaje={CONSECUENCIA_CLAVE}
          textoConfirmar="Sí, restablecer"
          textoEnviando="Restableciendo…"
          enviando={clave.enviando}
          error={clave.error}
          confirmarBloqueado={clave.bloqueado}
          onConfirmar={clave.confirmar}
          onCerrar={clave.cerrar}
          alCerrarFoco={clave.alCerrarFoco}
        />
      ) : null}
    </div>
  );
}

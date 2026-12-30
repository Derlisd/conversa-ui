"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { Share2 } from "lucide-react";
import { BotonEnviar, Button, Campo, Input, Nota, PaginaFormulario, SeccionFormulario, useRemontarAlOcultarse } from "@/components/ui";
import { conservarLoEscrito } from "@/componentes/conservar-lo-escrito";
import { IdentidadEmpresa } from "@/componentes/identidad-empresa";
import { nombreDeTipo } from "@/lib/alertas";
import { paginaDeRedes, type EstadoPagina, type PaginaEncontrada } from "../acciones";

type Props = { tenantId: string; nombreEmpresa: string; slug: string; ruc: string | null };

const RESPUESTAS_AUTOMATICAS =
  "Apagá las respuestas automáticas de Meta (en Meta Business Suite, Bandeja de entrada, Automatizaciones): si quedan prendidas, la persona recibe dos respuestas.";

const RESULTADO = { CREADO: "conectado", ACTUALIZADO: "ya estaba conectado; se actualizó", REACTIVADO: "reactivado" } as const;

/** Instagram y Messenger por la página de Facebook: comprobar, elegir y conectar. El token nunca vuelve del servidor. */
export function ConectarRedes(props: Props) {
  // Al salir de la pantalla (Activity) se remonta: el token tipeado no queda esperando en el DOM oculto.
  const ronda = useRemontarAlOcultarse();
  return <Conectar key={ronda} {...props} />;
}

function Conectar({ tenantId, nombreEmpresa, slug, ruc }: Props) {
  const router = useRouter();
  const [estado, accion, pendiente] = useActionState<EstadoPagina, FormData>(paginaDeRedes, {});
  const [paginaId, setPaginaId] = useState("");
  const [token, setToken] = useState("");
  // Lo encontrado vale para lo que se comprobó: si se cambia la página o el token, hay que comprobar de nuevo.
  const [cambiado, setCambiado] = useState(false);
  // Lo escrito mientras se esperaba a Meta: la respuesta que llega es de lo anterior y no vale para lo que se ve.
  const [cambiadoEsperando, setCambiadoEsperando] = useState(false);
  const [visto, setVisto] = useState(estado);
  if (estado !== visto) {
    setVisto(estado);
    setCambiado(cambiadoEsperando);
    setCambiadoEsperando(false);
    if (estado.hecho) setToken("");
  }
  const encontrado = cambiado ? undefined : estado.encontrado;
  const volver = () => router.push(`/empresas/${tenantId}/canales`);
  const escribir = (guardar: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    guardar(e.target.value);
    setCambiado(true);
    if (pendiente) setCambiadoEsperando(true);
  };

  return (
    <PaginaFormulario
      eyebrow="Canales"
      titulo="Conectar Instagram y Facebook"
      descripcion={
        <>
          en <b>{nombreEmpresa}</b>
          <IdentidadEmpresa slug={slug} ruc={ruc} />
        </>
      }
      etiquetaVolver="Volver a Canales"
      onVolver={volver}
    >
      {estado.hecho ? (
        <div role="status" className="flex flex-col gap-3">
          <Nota tono="ok">
            <p>
              <b>Página conectada.</b>
            </p>
            <ul>
              {estado.hecho.canales.map((c) => (
                <li key={c.proveedor}>
                  {nombreDeTipo(c.proveedor === "META_INSTAGRAM" ? "INSTAGRAM" : "MESSENGER")}: {c.identificador} ({RESULTADO[c.resultado]})
                </li>
              ))}
            </ul>
          </Nota>
          {estado.hecho.avisos.map((a) => (
            <Nota tono="warn" key={a}>
              {a}
            </Nota>
          ))}
          <Nota tono="warn">{RESPUESTAS_AUTOMATICAS}</Nota>
          <Button asChild className="w-fit">
            <Link href={`/empresas/${tenantId}/canales`}>Ver los canales</Link>
          </Button>
        </div>
      ) : (
        <form action={accion} {...conservarLoEscrito(true)} className="flex flex-col gap-4">
          {estado.error ? <Nota tono="bad">{estado.error}</Nota> : null}
          <input type="hidden" name="tenant_id" value={tenantId} />
          <input type="hidden" name="paso" value={encontrado ? "conectar" : "comprobar"} />
          <SeccionFormulario titulo="Página de Facebook" icono={<Share2 aria-hidden />}>
            <Campo etiqueta="Id de la página" requerido ayuda="En la página de Facebook: Información, Transparencia de la página.">
              <Input name="pagina_id" inputMode="numeric" required autoComplete="off" spellCheck={false} value={paginaId} onChange={escribir(setPaginaId)} className="font-mono" />
            </Campo>
            <Campo etiqueta="Identificador de acceso (Access token)" requerido ayuda="De un usuario de sistema del negocio, que no vence. Se comprueba con Meta y se guarda cifrado; no se vuelve a mostrar.">
              <Input name="access_token" type="password" required autoComplete="new-password" spellCheck={false} value={token} onChange={escribir(setToken)} className="font-mono" />
            </Campo>
          </SeccionFormulario>
          {encontrado ? <Eleccion key={encontrado.pagina.id} encontrado={encontrado} /> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={volver}>
              Cancelar
            </Button>
            <BotonEnviar disabled={pendiente}>
              {pendiente ? "Hablando con Meta…" : encontrado ? "Conectar" : "Comprobar la página"}
            </BotonEnviar>
          </div>
        </form>
      )}
    </PaginaFormulario>
  );
}

function Eleccion({ encontrado }: { encontrado: PaginaEncontrada }) {
  const { pagina, instagram, permisos_faltan_instagram: faltan, instagram_anterior: anterior, conectados, avisos } = encontrado;
  const [messenger, setMessenger] = useState(true);
  const [conInstagram, setConInstagram] = useState(true);
  const hayInstagram = instagram !== null && faltan.length === 0;

  return (
    <SeccionFormulario titulo={`Qué conectar de ${pagina.nombre}`}>
      <div className="col-span-full flex flex-col gap-3">
        <Casilla valor="MESSENGER" marcada={messenger} alCambiar={setMessenger} nota={conectados.messenger ? "ya conectado" : undefined}>
          Messenger: los mensajes de la página {pagina.nombre}
        </Casilla>
        <Casilla valor="INSTAGRAM" marcada={hayInstagram && conInstagram} alCambiar={setConInstagram} apagada={!hayInstagram} nota={conectados.instagram ? "ya conectado" : undefined}>
          Instagram{instagram?.usuario ? `: @${instagram.usuario}` : ""}
        </Casilla>
        {faltan.length > 0 ? (
          <Nota tono="warn">
            No podemos ver el Instagram de la página: al token le faltan estos permisos: {faltan.join(", ")}. Generá otro que los tenga y comprobá de nuevo.
          </Nota>
        ) : instagram === null ? (
          <Nota tono="warn">
            La página no tiene una cuenta de Instagram vinculada. Para vincularla: la cuenta tiene que ser profesional (de empresa o de creador); en la
            configuración de la página de Facebook entrá a Cuentas vinculadas, Instagram, y conectala. Después, en la app de Instagram, permití el acceso a
            los mensajes (Configuración, Mensajes y respuestas a historias, Herramientas conectadas) y comprobá de nuevo.
          </Nota>
        ) : null}
        {anterior ? (
          <Nota tono="warn">
            {instagram
              ? `La página tenía conectada la cuenta ${anterior.identificador} y ahora tiene otra. Al conectar Instagram, el canal de ${anterior.identificador} se da de baja y se conecta el nuevo. Si conectás solo Messenger, el canal anterior queda sin renovar.`
              : `El canal de ${anterior.identificador} queda sin renovar: la página ya no tiene vinculada esa cuenta.`}
          </Nota>
        ) : null}
        {avisos.map((a) => (
          <Nota tono="warn" key={a}>
            {a}
          </Nota>
        ))}
        <p className="text-xs text-muted-foreground">{RESPUESTAS_AUTOMATICAS}</p>
      </div>
    </SeccionFormulario>
  );
}

function Casilla({ valor, marcada, alCambiar, apagada, nota, children }: { valor: string; marcada: boolean; alCambiar: (v: boolean) => void; apagada?: boolean; nota?: string; children: React.ReactNode }) {
  return (
    <label className="flex items-center gap-2.5 text-sm text-ink">
      <input type="checkbox" name="canales" value={valor} checked={marcada} disabled={apagada} onChange={(e) => alCambiar(e.target.checked)} className="size-4 accent-primary" />
      <span>
        {children}
        {nota ? <span className="text-muted-foreground"> ({nota})</span> : null}
      </span>
    </label>
  );
}

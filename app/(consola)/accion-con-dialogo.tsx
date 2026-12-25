"use client";

import { useActionState, useId, useState, type ReactNode } from "react";
import { BotonEnviar, Button, CajaSecreto, Campo, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, Input, Nota, useHidratado, useRemontarAlOcultarse } from "@/components/ui";
import { MOTIVO_MAX, MOTIVO_MIN } from "./empresas/[tenantId]/webhooks/motivo";
import type { EstadoAccion } from "./accion";

type Props = {
  /** La Server Action ya con sus ids atados (`.bind(null, tenantId, …)`): los ids no viajan por campos editables. */
  accion: (previo: EstadoAccion, datos: FormData) => Promise<EstadoAccion>;
  /** Lo que dice el botón que abre el diálogo. */
  boton: string;
  /** A quién se aplica (email, nombre): entra en el nombre accesible, porque una tabla repite el mismo botón por fila. */
  contexto?: string;
  titulo: string;
  /** Qué va a pasar, dicho ANTES de que pase. */
  mensaje: ReactNode;
  confirmar: string;
  enCurso: string;
  destructivo?: boolean;
  variante?: "default" | "outline" | "ghost" | "destructive";
  /** Pide un motivo (3 a 200 caracteres, obligatorio): queda registrado con el nombre de quien lo hace. */
  motivo?: boolean;
  /** Campos propios de la acción (ej. el rol nuevo). */
  children?: ReactNode;
  /** Si la acción devuelve un secreto: cómo se presenta (se muestra una vez). */
  secreto?: { titulo: string; aviso: string; etiqueta: string };
  /**
   * Modo controlado, SIN botón propio: el diálogo lo abre quien lo tiene (el ítem de un `MenuAcciones`). Sólo se usa ya hidratado;
   * antes de hidratar la pantalla ofrece la versión con botón, que degrada a un formulario real.
   */
  controlado?: { abierto: boolean; alCambiar: (abierto: boolean) => void };
};

/**
 * Un botón que abre un diálogo de confirmación y manda UNA Server Action. Antes de hidratar el botón no abre nada, así
 * que el mismo formulario se ofrece en un `<details>`: degrada a un POST real. Al volver con «Atrás» (Activity) se
 * remonta, para que un secreto mostrado no reaparezca.
 */
export function AccionConDialogo(props: Props) {
  const ronda = useRemontarAlOcultarse();
  return <Cuerpo key={ronda} {...props} />;
}

function Cuerpo({ accion, boton, contexto, titulo, mensaje, confirmar, enCurso, destructivo = false, variante, motivo = false, children, secreto, controlado }: Props) {
  const [estado, enviar, pendiente] = useActionState<EstadoAccion, FormData>(accion, {});
  const [abiertoPropio, setAbiertoPropio] = useState(false);
  const abierto = controlado ? controlado.abierto : abiertoPropio;
  const setAbierto = controlado ? controlado.alCambiar : setAbiertoPropio;
  const [visto, setVisto] = useState(estado);
  const [ocultado, setOcultado] = useState<EstadoAccion | null>(null);
  // Cada respuesta de la acción es un objeto nuevo: al llegar una buena sin secreto, el diálogo se cierra solo.
  if (visto !== estado) {
    setVisto(estado);
    if (estado.ok && !estado.secreto && !estado.aviso) setAbierto(false);
  }
  // Cerrar el aviso o el secreto cierra también el diálogo de confirmación: si no, al ocultarlo reaparece la pregunta ya respondida.
  const ocultar = () => {
    setOcultado(estado);
    setAbierto(false);
  };
  const hidratado = useHidratado();
  const id = useId();
  const verSecreto = !!secreto && !!estado.secreto && ocultado !== estado;
  const sufijo = contexto ? <span className="sr-only"> ({contexto})</span> : null;
  const campos = (
    <>
      {estado.error ? <Nota tono="bad">{estado.error}</Nota> : null}
      {children}
      {motivo ? (
        <Campo id={`${id}-motivo`} etiqueta="Motivo (obligatorio)" requerido ayuda={`De ${MOTIVO_MIN} a ${MOTIVO_MAX} caracteres. Queda registrado con tu nombre y la fecha.`}>
          <Input name="motivo" type="text" required minLength={MOTIVO_MIN} maxLength={MOTIVO_MAX} autoComplete="off" />
        </Campo>
      ) : null}
    </>
  );

  if (estado.ok && estado.aviso && ocultado !== estado) {
    return (
      <Dialog open onOpenChange={(a) => !a && ocultar()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{titulo}</DialogTitle>
            <DialogDescription>{contexto}</DialogDescription>
          </DialogHeader>
          <div role="status">
            <Nota tono="warn">{estado.aviso}</Nota>
          </div>
          <DialogFooter>
            <Button type="button" onClick={ocultar}>
              Entendido
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  if (verSecreto && secreto) {
    return (
      <Dialog open onOpenChange={(a) => !a && ocultar()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{titulo}</DialogTitle>
            <DialogDescription>{contexto}</DialogDescription>
          </DialogHeader>
          <CajaSecreto titulo={secreto.titulo} aviso={secreto.aviso} valor={estado.secreto!} etiquetaValor={secreto.etiqueta} alCerrar={ocultar} />
        </DialogContent>
      </Dialog>
    );
  }

  if (!hidratado && !controlado) {
    return (
      <details className="text-left">
        <summary className="cursor-pointer text-sm font-medium text-ink">
          {boton}
          {sufijo}
        </summary>
        <form action={enviar} className="mt-2 flex max-w-md flex-col gap-3">
          {estado.ok && estado.aviso ? <Nota tono="warn">{estado.aviso}</Nota> : null}
          <p className="text-xs text-muted-foreground">{mensaje}</p>
          {campos}
          <BotonEnviar variant={destructivo ? "destructive" : "default"} className="w-fit">
            {confirmar}
          </BotonEnviar>
        </form>
      </details>
    );
  }

  return (
    <Dialog open={abierto} onOpenChange={(a) => !pendiente && setAbierto(a)}>
      {controlado ? null : (
        <DialogTrigger asChild>
          <Button type="button" variant={variante ?? (destructivo ? "destructive" : "outline")} size="sm" onClick={(e) => e.stopPropagation()}>
            {boton}
            {sufijo}
          </Button>
        </DialogTrigger>
      )}
      <DialogContent onClick={(e) => e.stopPropagation()}>
        <form action={enviar} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{titulo}</DialogTitle>
            <DialogDescription>{mensaje}</DialogDescription>
          </DialogHeader>
          {campos}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAbierto(false)} disabled={pendiente}>
              Cancelar
            </Button>
            <BotonEnviar variant={destructivo ? "destructive" : "default"} disabled={pendiente}>
              {pendiente ? enCurso : confirmar}
              {sufijo}
            </BotonEnviar>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

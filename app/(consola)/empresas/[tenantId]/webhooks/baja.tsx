"use client";

import { useActionState, useState } from "react";
import { BotonEnviar, Button, Campo, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, Input, Nota, useHidratado } from "@/components/ui";
import { darDeBajaAction, type EstadoBaja } from "./acciones";
import { MOTIVO_MAX, MOTIVO_MIN } from "./motivo";

/**
 * La baja de UN endpoint, en un diálogo. Dice qué va a pasar ANTES de que pase (nada de "¿Está seguro?") y pide el
 * motivo, obligatorio: `required` acá, y la Server Action lo vuelve a exigir (el navegador no es una garantía).
 * Los ids van atados a la acción con `bind`, no en campos editables.
 */
export function DarDeBaja({
  tenantId,
  webhookId,
  destino,
  activo,
  pendientes,
  rendidas,
}: {
  tenantId: string;
  webhookId: string;
  /** A dónde va el endpoint (sólo origen y ruta): entra en el nombre accesible, porque la pantalla tiene N formularios iguales. */
  destino: string;
  /** Un endpoint ya inactivo no se "desactiva" otra vez: lo que queda por hacer es cancelar sus entregas. */
  activo: boolean;
  pendientes: number;
  rendidas: number;
}) {
  const [estado, accion, pendiente] = useActionState<EstadoBaja, FormData>(darDeBajaAction.bind(null, tenantId, webhookId), {});
  const [abierto, setAbierto] = useState(false);
  // El éxito es un redirect: la acción no devuelve nada, el componente sigue montado y `estado` queda el mismo objeto de
  // antes del envío. Un fallo, en cambio, trae un `estado` nuevo (una Server Action entrega un objeto por respuesta).
  const [envio, setEnvio] = useState({ pendiente: false, estado });
  if (envio.pendiente !== pendiente) {
    setEnvio({ pendiente, estado });
    if (envio.pendiente && estado === envio.estado) setAbierto(false);
  }
  const hidratado = useHidratado();
  const id = `motivo-${webhookId}`;
  const idEfecto = `efecto-${webhookId}`;
  const etiquetaBoton = activo ? "Dar de baja este endpoint" : "Cancelar las entregas que le quedan";
  if (!hidratado) {
    // Antes de hidratar el botón del diálogo no hace nada: un <details> con el mismo formulario degrada a un POST real.
    return (
      <details className="self-start text-left">
        <summary className="cursor-pointer text-sm font-medium text-ink">
          {etiquetaBoton}
          <span className="sr-only"> ({destino})</span>
        </summary>
        <form action={accion} className="mt-2 flex max-w-md flex-col gap-3">
          {estado.error ? <Nota tono="bad">{estado.error}</Nota> : null}
          <p className="text-xs text-muted-foreground">
            Queda registrado con tu nombre, la fecha y el motivo que escribas. Va a cancelar las entregas pendientes ({pendientes}) y rendidas ({rendidas}).
          </p>
          <Campo id={id} etiqueta="Motivo (obligatorio)" requerido>
            <Input name="motivo" type="text" required minLength={MOTIVO_MIN} maxLength={MOTIVO_MAX} autoComplete="off" />
          </Campo>
          <BotonEnviar variant={activo ? "destructive" : "default"} className="w-fit">
            Confirmar
          </BotonEnviar>
        </form>
      </details>
    );
  }
  return (
    <Dialog open={abierto} onOpenChange={setAbierto}>
      <DialogTrigger asChild>
        <Button type="button" variant={activo ? "destructive" : "outline"} size="sm" className="self-start">
          {activo ? "Dar de baja este endpoint" : "Cancelar las entregas que le quedan"}
          <span className="sr-only"> ({destino})</span>
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form action={accion} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{activo ? "Dar de baja este endpoint" : "Cancelar las entregas que le quedan"}</DialogTitle>
            <DialogDescription>
              <span id={idEfecto}>
              {activo ? (
                <>Va a desactivar este endpoint y a cancelar sus entregas pendientes ({pendientes}) y rendidas ({rendidas}).</>
              ) : (
                <>Este endpoint ya está dado de baja. Va a cancelar las entregas que le quedan: pendientes ({pendientes}) y rendidas ({rendidas}). El registro de la baja anterior (quién, cuándo y por qué) no cambia.</>
              )}{" "}
              Queda registrado con tu nombre, la fecha y el motivo que escribas. Las entregas que ya llegaron no se tocan.
              </span>
            </DialogDescription>
          </DialogHeader>
          {estado.error ? <Nota tono="bad">{estado.error}</Nota> : null}
          <Campo
            id={id}
            etiqueta="Motivo (obligatorio)"
            requerido
            ayuda={`De ${MOTIVO_MIN} a ${MOTIVO_MAX} caracteres. Por ejemplo: el cliente cerró ese endpoint.`}
          >
            <Input name="motivo" type="text" required minLength={MOTIVO_MIN} maxLength={MOTIVO_MAX} autoComplete="off" aria-describedby={`${id}-ayuda ${idEfecto}`} />
          </Campo>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAbierto(false)}>
              Cancelar
            </Button>
            <BotonEnviar variant={activo ? "destructive" : "default"} disabled={pendiente}>
              {pendiente ? "Dando de baja…" : activo ? "Dar de baja y cancelar sus entregas" : "Cancelar sus entregas"}
              <span className="sr-only"> ({destino})</span>
            </BotonEnviar>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

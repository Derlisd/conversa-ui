import { Button, Nota } from "@/components/ui";
import { recargarPagina } from "@/lib/bandeja/navegar";
import type { EstadoAccion } from "@/lib/formulario";

/** El motivo del rechazo y, si solo se arregla recargando, el botón. Para adentro de una `Nota`. */
export function TextoDeError({ estado: { error, recargar } }: { estado: EstadoAccion }) {
  if (!recargar) return error;
  return (
    <span className="flex flex-col items-start gap-2">
      {error}
      <Button type="button" variant="outline" size="sm" onClick={recargarPagina}>
        Recargar la página
      </Button>
    </span>
  );
}

/** Lo que respondió una acción: el error como alerta (la `Nota` ya lo es), el resultado como estado. */
export function Aviso({ estado }: { estado: EstadoAccion }) {
  if (estado.error)
    return (
      <Nota tono="bad">
        <TextoDeError estado={estado} />
      </Nota>
    );
  return estado.hecho ? (
    <div role="status">
      <Nota tono="ok">{estado.hecho}</Nota>
    </div>
  ) : null;
}

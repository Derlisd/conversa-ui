import { Nota } from "@/components/ui";
import type { EstadoAccion } from "@/lib/formulario";

/** Lo que respondió una acción: el error como alerta, el resultado como estado. */
export function Aviso({ estado }: { estado: EstadoAccion }) {
  if (estado.error) {
    return (
      <div role="alert">
        <Nota tono="bad">{estado.error}</Nota>
      </div>
    );
  }
  return estado.hecho ? (
    <div role="status">
      <Nota tono="ok">{estado.hecho}</Nota>
    </div>
  ) : null;
}

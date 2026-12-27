import { IconoCanal } from "@/componentes/canal";
import { nombreDeCanalCorto } from "@/lib/canal";
import { nombreDeContacto } from "@/lib/contacto";
import type { FilaSeguimiento } from "@/lib/seguimiento";

/** El cliente de un recordatorio: su nombre y, debajo, el teléfono o, si el canal no lo da, por dónde escribe. */
export function ContactoDeSeguimiento({ f }: { f: Pick<FilaSeguimiento, "contacto" | "canal_tipo"> }) {
  const { contacto, canal_tipo: tipo } = f;
  const nombre = contacto.nombre?.trim();
  return (
    <>
      <span className="block">{nombreDeContacto(contacto, tipo)}</span>
      {contacto.telefono
        ? nombre && <span className="block text-xs font-normal text-muted-foreground tabular-nums">{contacto.telefono}</span>
        : tipo && (
            <span className="flex items-center gap-1 text-xs font-normal text-muted-foreground">
              <IconoCanal tipo={tipo} />
              {nombreDeCanalCorto(tipo)}
            </span>
          )}
    </>
  );
}

/** El borrado de datos de quien está en la conversación abierta, una sola vez aunque el panel se dibuje en dos lugares. Solo ADMIN. */
import { useCallback, useEffect, useState } from "react";
import type { BorradoDeContacto } from "@/lib/borrado";
import { pedir } from "./cliente";
import { mensajeDeError } from "./errores";

export type BorradoBandeja = {
  contactoId: string | null;
  datos: BorradoDeContacto | null;
  error: string | null;
  /** Cómo salió lo último que se hizo acá. */
  aviso: string | null;
  recargar(): void;
  /** `borro`: los datos se borraron, así que lo que hay en pantalla quedó viejo. */
  hecho(aviso: string, borro: boolean): void;
};

/**
 * `contactoId`: el de la conversación abierta, o nada si quien mira no puede (un AGENTE) o todavía no se sabe. `version` cambia cuando
 * la persona escribe: ahí puede haber llegado su pedido.
 */
export function useBorrado(conversacionId: string | null, contactoId: string | undefined, version: string | null, alBorrar: () => void): BorradoBandeja {
  // Al releer la conversación el contacto falta un momento: se recuerda, para no vaciar lo que se está mirando.
  const [visto, setVisto] = useState<{ conv: string | null; contacto: string } | null>(null);
  if (contactoId && (visto?.conv !== conversacionId || visto.contacto !== contactoId)) setVisto({ conv: conversacionId, contacto: contactoId });
  const contacto = visto && visto.conv === conversacionId ? visto.contacto : null;
  const [vez, setVez] = useState(0);
  const [leido, setLeido] = useState<{ contacto: string; datos: BorradoDeContacto | null; error: string | null } | null>(null);
  const [aviso, setAviso] = useState<{ contacto: string; texto: string } | null>(null);

  useEffect(() => {
    if (!contacto) return;
    const control = new AbortController();
    pedir<BorradoDeContacto>(`borrado/contactos/${contacto}`, { propia: true, signal: control.signal }).then(
      (datos) => !control.signal.aborted && setLeido({ contacto, datos, error: null }),
      (e: unknown) => !control.signal.aborted && setLeido((previo) => ({ contacto, datos: previo?.contacto === contacto ? previo.datos : null, error: mensajeDeError(e) })),
    );
    return () => control.abort();
  }, [contacto, version, vez]);

  const recargar = useCallback(() => setVez((n) => n + 1), []);
  const hecho = useCallback(
    (texto: string, borro: boolean) => {
      if (contacto) setAviso({ contacto, texto });
      setVez((n) => n + 1);
      if (borro) alBorrar();
    },
    [contacto, alBorrar],
  );
  const mio = leido && leido.contacto === contacto ? leido : null;
  return { contactoId: contacto, datos: mio?.datos ?? null, error: mio?.error ?? null, aviso: aviso && aviso.contacto === contacto ? aviso.texto : null, recargar, hecho };
}

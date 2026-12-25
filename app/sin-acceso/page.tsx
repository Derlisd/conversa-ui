import Link from "next/link";
import { FormularioSalir } from "../entrar/salir";
import { Inbox, LogOut, ShieldOff } from "lucide-react";
import { Button, PantallaMensaje } from "@/components/ui";
import { RUTA_DE_LA_BANDEJA } from "@/lib/panel";

export const metadata = { title: "Sin acceso — Novasis Conecta" };

/**
 * La pantalla del `AGENTE` que llega al panel: la API le responde 403 (`RolGuard`). Su lugar es la bandeja.
 * Una pantalla en blanco se leería como un sistema roto; ésta dice qué le falta. El texto es cierto para él: no
 * le falta acceso a la consola del operador, le falta acceso al panel de su empresa.
 * Queda fuera de los grupos `(consola)` y `(panel)`: sin riel: desde acá solo se va a la bandeja o se sale.
 */
export default function SinAcceso() {
  return (
    <main>
      <PantallaMensaje
        completa
        tono="warn"
        icono={<ShieldOff />}
        titulo="Tu cuenta no tiene acceso al panel de tu empresa"
        descripcion="El panel es sólo para quien administra la empresa. Si creés que es un error, pedile a quien administra tu empresa que te dé ese rol."
      >
        <div className="flex flex-wrap justify-center gap-2">
          <Button asChild>
            <Link href={RUTA_DE_LA_BANDEJA}>
              <Inbox aria-hidden />
              Abrir la bandeja
            </Link>
          </Button>
          <FormularioSalir>
            <Button type="submit" variant="outline">
              <LogOut aria-hidden />
              Salir
            </Button>
          </FormularioSalir>
        </div>
      </PantallaMensaje>
    </main>
  );
}

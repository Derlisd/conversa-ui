import { salir } from "../entrar/acciones";
import { LogOut, ShieldOff } from "lucide-react";
import { Button, PantallaMensaje } from "@/components/ui";

export const metadata = { title: "Sin acceso — Novasis Conecta" };

/**
 * La pantalla del `AGENTE`: entra (login válido), va al panel de su empresa y la API le responde 403 (`RolGuard`).
 * Una pantalla en blanco se leería como un sistema roto; ésta dice qué le falta. El texto es cierto para él: no
 * le falta acceso a la consola del operador, le falta acceso al panel de su empresa.
 * Queda fuera de los grupos `(consola)` y `(panel)`: sin riel, porque no hay nada a dónde ir.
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
        <form action={salir}>
          <Button type="submit">
            <LogOut aria-hidden />
            Salir
          </Button>
        </form>
      </PantallaMensaje>
    </main>
  );
}

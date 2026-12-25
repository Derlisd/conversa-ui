import { Building2 } from "lucide-react";
import { Button, PantallaMensaje } from "@/components/ui";
import { RUTA_DEL_PANEL } from "@/lib/panel";

export const metadata = { title: "No se guardó — Novasis Conecta" };

/** Adonde va `exigirPersona` cuando el envío rechazado no puede mostrar su error (la página todavía no había terminado de cargar). */
export default function OtraEmpresa() {
  return (
    <main>
      <PantallaMensaje
        completa
        tono="warn"
        icono={<Building2 />}
        titulo="No guardamos nada"
        descripcion="En este navegador se entró con otra empresa u otra persona después de abrir la pantalla. Fijate en qué empresa estás antes de volver a cargarlo."
      >
        <Button asChild>
          {/* Un enlace común: la pantalla vieja no tiene que quedar guardada. */}
          <a href={RUTA_DEL_PANEL}>Ir al panel</a>
        </Button>
      </PantallaMensaje>
    </main>
  );
}

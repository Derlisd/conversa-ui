import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { personaDe } from "@/lib/bandeja/persona-servidor";
import { leerSesion } from "@/lib/sesion";
import { ProveedorPersona } from "./persona";

/**
 * Lo que se guarda desde acá va con la persona y la empresa para las que se dibujó (`exigirPersona`). Va en CADA página y no en el
 * marco: el marco no se vuelve a dibujar al navegar. Con otra persona empieza de nuevo, sin nada de lo que se estaba cambiando.
 */
export async function PantallaDeLaPersona({ children }: { children: ReactNode }) {
  const sesion = await leerSesion();
  if (!sesion) redirect("/entrar");
  const persona = personaDe(sesion);
  return (
    <ProveedorPersona key={persona} persona={persona}>
      {children}
    </ProveedorPersona>
  );
}

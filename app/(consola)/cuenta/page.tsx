import { redirect } from "next/navigation";
import { Button, Campo, PageHeader, SeccionFormulario } from "@/components/ui";
import { leerSesion } from "@/lib/sesion";
import { FormularioSalir } from "@/app/entrar/salir";
import { salir } from "./acciones";

export const metadata = { title: "Tu cuenta — Novasis Conecta" };

/**
 * Quién sos y salir. Mínima a propósito (ruling P2-K): sin cambio de contraseña ni de empresa, que no existen.
 * El email sale de la cookie (`leerSesion`), que no lleva el token.
 */
export default async function Cuenta() {
  const sesion = await leerSesion();
  if (!sesion) redirect("/entrar");
  return (
    <div className="flex max-w-xl flex-col gap-4">
      <PageHeader titulo="Tu cuenta" descripcion="Quién está usando esta consola." />
      <SeccionFormulario titulo="Sesión" minCampo="100%">
        <Campo etiqueta="Email">
          <p className="font-mono text-[15px] text-ink">{sesion.email}</p>
        </Campo>
        <FormularioSalir salir={salir} className="flex flex-col items-start gap-1.5">
          <Button type="submit" variant="outline">
            Salir
          </Button>
          <p className="text-xs text-muted-foreground">Salir cierra la sesión en este navegador.</p>
        </FormularioSalir>
      </SeccionFormulario>
    </div>
  );
}

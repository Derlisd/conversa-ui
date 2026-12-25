import { LogOut, MessagesSquare } from "lucide-react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { FormularioSalir } from "@/app/entrar/salir";
import { Button, PantallaMensaje } from "@/components/ui";
import { apiFetch, ErrorApi } from "@/lib/api";
import { personaDe } from "@/lib/bandeja/persona-servidor";
import { leerSesion } from "@/lib/sesion";
import { AplicacionBandeja, type Contexto } from "./_componentes/aplicacion";

type Acceso = Pick<Contexto, "rol" | "soloLectura"> | "sin_habilitar" | "suspendida";

const codigoDe = (e: ErrorApi) => (e.cuerpo as { codigo?: unknown } | null)?.codigo;

/**
 * El JWT no lleva el rol: lo dice la API. `ajustes` es solo de ADMIN; si da 403, `contadores` dice si un AGENTE puede usar la
 * bandeja. Un 401 con la sesión viva es la empresa suspendida (ver `leerSeccionDelPanel`).
 */
async function leerAcceso(): Promise<Acceso> {
  try {
    const { modo } = await apiFetch<{ modo: string }>("/bandeja/ajustes");
    return { rol: "ADMIN", soloLectura: modo === "CHATWOOT" };
  } catch (error) {
    if (!(error instanceof ErrorApi)) throw error;
    if (error.status === 401) return "suspendida";
    if (error.status !== 403) throw error;
  }
  try {
    await apiFetch("/bandeja/contadores");
    return { rol: "AGENTE", soloLectura: false };
  } catch (error) {
    if (!(error instanceof ErrorApi)) throw error;
    if (error.status === 401) return "suspendida";
    const codigo = codigoDe(error);
    if (codigo === "BANDEJA_SOLO_ADMIN" || codigo === "BANDEJA_EN_MODO_CHATWOOT") return "sin_habilitar";
    throw error;
  }
}

export default async function Bandeja() {
  await connection();
  const sesion = await leerSesion();
  if (!sesion) redirect("/entrar");

  const acceso = await leerAcceso();
  if (acceso === "suspendida") redirect("/mi-empresa");
  if (acceso === "sin_habilitar") {
    return (
      <main>
        <PantallaMensaje
          completa
          tono="info"
          icono={<MessagesSquare />}
          titulo="La bandeja todavía no está habilitada"
          descripcion="Pedile a quien administra tu empresa que la habilite. Cuando lo haga, recargá esta página."
        >
          <FormularioSalir>
            <Button type="submit" variant="outline">
              <LogOut aria-hidden />
              Salir
            </Button>
          </FormularioSalir>
        </PantallaMensaje>
      </main>
    );
  }
  const persona = personaDe(sesion);
  return <AplicacionBandeja key={persona} persona={persona} contexto={{ yo: sesion.usuarioId, ...acceso }} />;
}

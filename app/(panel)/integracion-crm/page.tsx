import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/ui";
import { FormularioIntegracionCrm } from "@/componentes/formulario-integracion-crm";
import { leerCanalesSiSePuede, leerSiSePuede } from "@/lib/alcance-servidor";
import { ErrorApi, apiFetch } from "@/lib/api";
import { leerMiIntegracionCrm } from "@/lib/panel";
import { leerPersona } from "@/lib/persona-del-panel";
import { PantallaDeLaPersona } from "../pantalla-de-la-persona";
import { guardarIntegracionCrmAction } from "./acciones";

export const metadata = { title: "Integración con el CRM — Novasis Conecta" };

/**
 * Cualquier miembro lee la configuración, pero sólo un ADMIN la guarda. El JWT no lleva el rol: se averigua con la única lectura
 * que es sólo de administradores (`/mi-empresa/personas`). Un 403 acá es «no sos administrador»: el formulario queda de sólo lectura.
 * (Una lectura que falla por otra causa no cambia nada: la API vuelve a juzgar el PUT.)
 */
async function esAdministrador(): Promise<boolean> {
  try {
    await apiFetch("/mi-empresa/personas?pagina=1&tamanio=1");
    return true;
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 403) return false;
    unstable_rethrow(error);
    return true;
  }
}

export default async function IntegracionCrm() {
  await connection();
  const persona = await leerPersona();
  const [datos, admin, bandeja, canales, bot] = await Promise.all([
    leerMiIntegracionCrm(),
    esAdministrador(),
    // Estas tres son solo para avisar qué opción hoy no tiene efecto.
    leerSiSePuede<{ modo?: "CHATWOOT" | "CONECTA" }>("/bandeja/ajustes"),
    leerCanalesSiSePuede(),
    leerSiSePuede<{ activo: boolean; habilidades?: Record<string, { activa: boolean }> }>("/panel/bot"),
  ]);
  return (
    <PantallaDeLaPersona>
      <PageHeader eyebrow="Configuración" titulo="Integración con el CRM" descripcion="Qué hace Novasis Conecta con los datos de tus conversaciones: resúmenes, leads, copiloto, transcripción y validador de números." />
      <FormularioIntegracionCrm datos={datos} guardar={guardarIntegracionCrmAction.bind(null, persona)} soloLectura={!admin} empresa={{ modo: bandeja?.modo ?? null, canales, bot }} />
    </PantallaDeLaPersona>
  );
}

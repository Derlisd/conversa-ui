import { Suspense } from "react";
import { connection } from "next/server";
import { leerSesion } from "@/lib/sesion";
import { CopilotoCliente } from "./copiloto-cliente";
import { EntrarPopup } from "./entrar-popup";

export const metadata = { title: "Copiloto — Novasis Conecta" };

/**
 * La Dashboard App de Chatwoot (iframe de `/copiloto`). Sin sesión de Conecta muestra el plan B: «Entrar» abre el login en una
 * ventana aparte y recarga al cerrarse. Esta ruta no está en el matcher de `proxy.ts` a propósito: redirigir a `/entrar` dentro del
 * iframe dejaría un login enmarcado, que Chatwoot y el navegador no dejan completar. El origen de Chatwoot sale de `CHATWOOT_ORIGEN`.
 */
async function Contenido() {
  await connection();
  const sesion = await leerSesion();
  if (!sesion) return <EntrarPopup />;
  const origen = process.env.CHATWOOT_ORIGEN ?? process.env.NEXT_PUBLIC_CHATWOOT_ORIGEN ?? "";
  return <CopilotoCliente origenChatwoot={origen} />;
}

export default function Copiloto() {
  // Leer la cookie es dato dinámico (`cacheComponents`): va dentro de un `Suspense`.
  return (
    <Suspense fallback={null}>
      <Contenido />
    </Suspense>
  );
}

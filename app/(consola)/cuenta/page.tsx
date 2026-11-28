import { redirect } from "next/navigation";
import { leerSesion } from "@/lib/sesion";
import estilos from "../empresas/empresas.module.css";
import propios from "../consumo/consumo.module.css";
import { salir } from "./acciones";

export const metadata = { title: "Tu cuenta — Conversa" };

/**
 * Quién sos y salir. Mínima a propósito (ruling P2-K): sin cambio de contraseña ni de empresa, que no existen.
 * El email sale de la cookie (`leerSesion`), que no lleva el token.
 */
export default async function Cuenta() {
  const sesion = await leerSesion();
  if (!sesion) redirect("/entrar");
  return (
    <>
      <div className={estilos.encabezado}>
        <div>
          <h1>Tu cuenta</h1>
          <p className={estilos.sub}>Quién está usando esta consola.</p>
        </div>
      </div>
      <div className={propios.cuenta}>
        <div className={estilos.campo}>
          <span className={estilos.etiqueta}>Email</span>
          <p className={propios.dato}>{sesion.email}</p>
        </div>
        <form action={salir}>
          <button type="submit" className={estilos.secundario}>
            Salir
          </button>
        </form>
        <p className={estilos.ayuda}>Salir cierra la sesión en este navegador.</p>
      </div>
    </>
  );
}

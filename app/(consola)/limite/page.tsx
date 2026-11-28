import Link from "next/link";
import estilos from "../consola.module.css";

export const metadata = { title: "Demasiadas consultas — Conversa" };

/**
 * La API cortó por throttle (429): `/operador/*` admite una cantidad de requests por minuto, y por D-C toda la
 * consola sale por una sola IP. Es un límite de ritmo, no una falla: lo dice con esas palabras para que nadie
 * busque la causa en la base ni en la API. Esto NO significa que no haya problemas: significa que todavía no pudimos mirarlos.
 */
export default function Limite() {
  return (
    <div role="alert" className={estilos.falla}>
      <h1>Demasiadas consultas en este minuto</h1>
      <p>
        La API limitó el ritmo de la consola (error 429, throttle de /operador). No es una falla de los datos ni de tu
        sesión, y NO significa que no haya problemas: todavía no pudimos mirarlos. Esperá un minuto y volvé a intentar.
      </p>
      <Link href="/hoy" className={estilos.reintentar}>
        Volver a Hoy
      </Link>
    </div>
  );
}

import { salir } from "../entrar/acciones";
import estilos from "../entrar/entrar.module.css";

export const metadata = { title: "Sin acceso — Conversa" };

/**
 * La pantalla del `AGENTE`: entra (login válido), va al panel de su empresa y la API le responde 403 (`RolGuard`).
 * Una pantalla en blanco se leería como un sistema roto; ésta dice qué le falta. El texto es cierto para él: no
 * le falta acceso a la consola del operador, le falta acceso al panel de su empresa.
 * Queda fuera de los grupos `(consola)` y `(panel)`: sin riel, porque no hay nada a dónde ir.
 */
export default function SinAcceso() {
  return (
    <main className={estilos.pantalla}>
      <div className={estilos.tarjeta}>
        <div className={estilos.marca} aria-hidden="true">
          C
        </div>
        <h1 className={estilos.titulo}>Tu cuenta no tiene acceso al panel de tu empresa</h1>
        <p className={estilos.sub}>
          El panel es sólo para quien administra la empresa. Si creés que es un error, pedile a quien administra tu
          empresa que te dé ese rol.
        </p>
        <form action={salir}>
          <button type="submit" className={estilos.boton}>
            Salir
          </button>
        </form>
      </div>
    </main>
  );
}

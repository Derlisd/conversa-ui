import { salir } from "../entrar/acciones";
import estilos from "../entrar/entrar.module.css";

export const metadata = { title: "Sin acceso — Conversa" };

/**
 * Review Focus 2: una persona real que no es operador tiene login válido
 * (es admin de su empresa), y la API le responde 404 a todo lo de `/operador`.
 * Una tabla vacía se leería como un sistema roto. Esta pantalla lo dice.
 * Queda fuera del grupo `(consola)`: sin riel, porque no hay nada a dónde ir.
 */
export default function SinAcceso() {
  return (
    <main className={estilos.pantalla}>
      <div className={estilos.tarjeta}>
        <div className={estilos.marca} aria-hidden="true">
          C
        </div>
        <h1 className={estilos.titulo}>Tu cuenta no tiene acceso a la consola de operador</h1>
        <p className={estilos.sub}>
          Tu email y tu contraseña son correctos, pero esta consola es sólo para quien administra el servicio. Si
          creés que es un error, pedíselo a quien te dio de alta.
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

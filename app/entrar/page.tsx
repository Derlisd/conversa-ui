import { Suspense } from "react";
import { AVISOS, type CodigoAviso } from "./avisos";
import { FormularioEntrar } from "./formulario";
import estilos from "./entrar.module.css";

export const metadata = { title: "Entrar — Conversa" };

/**
 * Leer `searchParams` es dato dinámico: con `cacheComponents` va dentro de un
 * `Suspense`, así el resto de la pantalla sigue estática. El código se traduce
 * con una tabla propia; un valor que no está en la tabla no muestra nada (el
 * texto nunca viene de la URL).
 */
async function Aviso({ buscar }: { buscar: Promise<{ [clave: string]: string | string[] | undefined }> }) {
  const { aviso } = await buscar;
  if (typeof aviso !== "string" || !Object.hasOwn(AVISOS, aviso)) return null;
  return (
    <p role="alert" className={estilos.aviso}>
      {AVISOS[aviso as CodigoAviso]}
    </p>
  );
}

export default function Entrar({ searchParams }: PageProps<"/entrar">) {
  return (
    <main className={estilos.pantalla}>
      <div className={estilos.tarjeta}>
        <div className={estilos.marca} aria-hidden="true">
          C
        </div>
        <h1 className={estilos.titulo}>Consola del operador</h1>
        <p className={estilos.sub}>Entrá con tu email y tu contraseña.</p>
        <Suspense fallback={null}>
          <Aviso buscar={searchParams} />
        </Suspense>
        <FormularioEntrar />
      </div>
    </main>
  );
}

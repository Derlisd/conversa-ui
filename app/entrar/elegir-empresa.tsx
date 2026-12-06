import { elegirEmpresa, type Empresa } from "./acciones";
import estilos from "./entrar.module.css";

/**
 * El segundo paso: una persona con más de una empresa elige a cuál entra.
 *
 * Es un `<form action>` común, sin estado de cliente. El `token_seleccion`
 * viaja en un campo oculto y vuelve a la Server Action tal cual: es el token de
 * 5 minutos que sólo sirve para `POST /auth/empresa`, no la sesión.
 *
 * Cada empresa es un botón `submit` con su `tenant_id` como valor, así que
 * elegir es un click y funciona igual sin JavaScript.
 */
export function ElegirEmpresa({ tokenSeleccion, empresas }: { tokenSeleccion: string; empresas: Empresa[] }) {
  return (
    <form action={elegirEmpresa}>
      <input type="hidden" name="token_seleccion" value={tokenSeleccion} />
      <h2 className={estilos.titulo}>Elegí una empresa</h2>
      <p className={estilos.sub}>Tu cuenta está en más de una. Podés cambiar de empresa saliendo y entrando de nuevo.</p>
      <div className={estilos.empresas}>
        {empresas.map((empresa) => (
          <button key={empresa.tenant_id} type="submit" name="tenant_id" value={empresa.tenant_id} className={estilos.empresa}>
            <span>{empresa.nombre}</span>
            <span className={estilos.rol}>{empresa.estado === "SUSPENDIDO" ? `${empresa.rol} · Suspendida` : empresa.rol}</span>
          </button>
        ))}
      </div>
    </form>
  );
}

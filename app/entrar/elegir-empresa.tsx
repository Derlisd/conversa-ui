import { elegirEmpresa, type Empresa } from "./acciones";
import type { ReactNode } from "react";
import { Button } from "@/components/ui";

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
export function ElegirEmpresa({ tokenSeleccion, empresas, children }: { tokenSeleccion: string; empresas: Empresa[]; children?: ReactNode }) {
  return (
    <form action={elegirEmpresa} className="flex flex-col gap-4">
      <input type="hidden" name="token_seleccion" value={tokenSeleccion} />
      {children}
      {empresas.map((empresa) => (
        <input key={empresa.tenant_id} type="hidden" name={`rol_${empresa.tenant_id}`} value={empresa.rol} />
      ))}
      <div>
        <h2 className="font-display text-base font-semibold text-ink">Elegí una empresa</h2>
        <p className="mt-1 text-sm text-muted-foreground">Tu cuenta está en más de una. Podés cambiar de empresa saliendo y entrando de nuevo.</p>
      </div>
      <div className="flex flex-col gap-2">
        {empresas.map((empresa) => (
          <Button
            key={empresa.tenant_id}
            type="submit"
            name="tenant_id"
            value={empresa.tenant_id}
            variant="outline"
            className="h-auto justify-between px-3 py-2.5 text-left"
          >
            <span>{empresa.nombre}</span>
            <span className="font-mono text-[11px] tracking-[0.12em] text-muted-foreground uppercase">
              {empresa.estado === "SUSPENDIDO" ? `${empresa.rol} · Suspendida` : empresa.rol}
            </span>
          </Button>
        ))}
      </div>
    </form>
  );
}

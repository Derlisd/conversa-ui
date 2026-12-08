/**
 * El identificador de una empresa, en texto secundario, al lado de su nombre: dos clientes pueden llamarse igual
 * («Colas SA») y sólo el slug —y el RUC— dicen cuál es. Va en cada lugar donde se nombra una empresa.
 */
export function IdentidadEmpresa({ slug, ruc }: { slug: string; ruc?: string | null }) {
  return (
    <span className="ml-1.5 font-mono text-xs font-normal text-muted-foreground">
      {slug}
      {ruc ? ` · RUC ${ruc}` : ""}
    </span>
  );
}

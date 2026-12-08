export type EstadoEmpresa = "todas" | "activas" | "suspendidas";
export type CanalesEmpresa = "todas" | "con" | "sin";
export type FiltroEmpresas = { texto: string; estado: EstadoEmpresa; canales: CanalesEmpresa };
export const FILTRO_EMPRESAS_VACIO: FiltroEmpresas = { texto: "", estado: "todas", canales: "todas" };

type Filtrable = { nombre: string; slug: string; ruc: string | null; suspendida: boolean; canales: number };

/** Sin acentos ni mayúsculas, para que «accion» encuentre «Acción». */
const normalizar = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Filtra por nombre, identificador o RUC (sin importar puntos ni guiones), estado y si tiene canales. */
export function filtrarEmpresas<T extends Filtrable>(empresas: T[], f: FiltroEmpresas): T[] {
  const texto = normalizar(f.texto.trim());
  const digitos = texto.replace(/\D/g, "");
  return empresas.filter((e) => {
    if (f.estado === "activas" && e.suspendida) return false;
    if (f.estado === "suspendidas" && !e.suspendida) return false;
    if (f.canales === "con" && e.canales === 0) return false;
    if (f.canales === "sin" && e.canales > 0) return false;
    if (!texto) return true;
    if (normalizar(e.nombre).includes(texto) || normalizar(e.slug).includes(texto)) return true;
    return digitos.length > 0 && digitos.length === texto.replace(/[.\-\s]/g, "").length && (e.ruc ?? "").replace(/\D/g, "").includes(digitos);
  });
}

/** Cuántos filtros del panel (no la búsqueda) están puestos. */
export const filtrosActivos = (f: FiltroEmpresas) => Number(f.estado !== "todas") + Number(f.canales !== "todas");

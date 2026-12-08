/** Sólo origen y ruta: la consulta o el usuario de una URL pueden llevar un token, y para decidir una baja no hacen falta. */
export function destino(url: string): string {
  try {
    const u = new URL(url);
    return `${u.origin}${u.pathname === "/" ? "" : u.pathname}`;
  } catch {
    return "(dirección ilegible)";
  }
}

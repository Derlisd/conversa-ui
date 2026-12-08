/** La API avisa si el borrado en Novasis quedó pendiente (el campo puede llamarse de varias formas mientras se cierra el contrato). */
export function borradoPendienteEnNovasis(r: unknown): boolean {
  if (typeof r !== "object" || r === null) return false;
  const o = r as Record<string, unknown>;
  return o.novasis_pendiente === true || o.pendiente_en_novasis === true || o.pendiente_novasis === true || o.novasis === "pendiente" || o.novasis === "PENDIENTE" || o.estado_novasis === "PENDIENTE";
}

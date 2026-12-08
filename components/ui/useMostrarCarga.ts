"use client"

import { useEffect, useState } from "react";

/**
 * Devuelve true solo si `cargando` dura más de `demora` ms. Evita el parpadeo:
 * si los datos llegan rápido, el esqueleto no aparece nunca.
 */
export function useMostrarCarga(cargando: boolean, demora = 150): boolean {
  const [vencido, setVencido] = useState(false);
  useEffect(() => {
    if (!cargando) return;
    const id = setTimeout(() => setVencido(true), demora);
    return () => {
      clearTimeout(id);
      setVencido(false);
    };
  }, [cargando, demora]);
  return cargando && vencido;
}

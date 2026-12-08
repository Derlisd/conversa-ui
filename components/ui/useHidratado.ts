"use client";

import { useSyncExternalStore } from "react";

/** `false` en el HTML del servidor y en el primer render del cliente (para que coincidan); `true` apenas hidrata. */
export function useHidratado(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

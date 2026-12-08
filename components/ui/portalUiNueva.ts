"use client"

import { createContext, useContext } from "react";

/** Nodo de portal del kit nuevo (lo provee <UiNueva>). */
export const PortalUiNuevaCtx = createContext<HTMLElement | null>(null);

/** Nodo donde los componentes con portal (Dialog, Select…) se montan, dentro del kit. */
export const usePortalUiNueva = () => useContext(PortalUiNuevaCtx);

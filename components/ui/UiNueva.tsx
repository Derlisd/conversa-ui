"use client"

import { useState, type ComponentProps, type ReactNode } from "react";
import { PortalUiNuevaCtx } from "./portalUiNueva";
import { TooltipProvider } from "./tooltip";

/**
 * Todo lo construido con el kit nuevo va dentro de esto: activa el reset acotado,
 * la tipografía nueva y da un portal propio, así los menús y diálogos flotantes
 * (que Radix monta fuera del árbol) también quedan bajo data-ui="nueva".
 */
export function UiNueva({ children, ...props }: { children: ReactNode } & ComponentProps<"div">) {
  const [portal, setPortal] = useState<HTMLDivElement | null>(null);
  return (
    <PortalUiNuevaCtx.Provider value={portal}>
      {/* Tooltips listos en toda pantalla del kit; 300 ms de demora (estándar). */}
      <TooltipProvider delayDuration={300}>
        <div {...props} data-ui="nueva">
          {children}
        </div>
      </TooltipProvider>
      <div data-ui="nueva" ref={setPortal} />
    </PortalUiNuevaCtx.Provider>
  );
}

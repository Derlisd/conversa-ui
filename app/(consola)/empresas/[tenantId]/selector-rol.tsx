"use client";

import { useState } from "react";
import { Campo, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui";

/** El rol a elegir. Radix crea su `<select>` nativo recién al hidratar: lo que viaja sale de este hidden, que ya viene en el HTML. */
export function SelectorRol({ actual }: { actual: string }) {
  const [rol, setRol] = useState(actual);
  return (
    <Campo etiqueta="Rol">
      <input type="hidden" name="rol" value={rol} />
      <Select value={rol} onValueChange={setRol}>
        <SelectTrigger className="w-full font-mono">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="ADMIN">ADMIN</SelectItem>
          <SelectItem value="AGENTE">AGENTE</SelectItem>
        </SelectContent>
      </Select>
    </Campo>
  );
}

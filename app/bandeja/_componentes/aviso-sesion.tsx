import { LogIn, RotateCw } from "lucide-react";
import { Button } from "@/components/ui";

/**
 * La sesión venció a mitad del trabajo. «Volver a entrar» abre otra pestaña: así lo escrito acá (que vive en memoria) no se
 * pierde, y al volver se sigue con la sesión nueva.
 */
export function AvisoSesion({ onReintentar }: { onReintentar?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-2 bg-warn-soft px-3 py-2.5 text-sm text-warn-ink">
      <p className="font-semibold">Tu sesión venció</p>
      <div className="flex gap-2">
        {onReintentar && (
          <Button type="button" variant="ghost" size="sm" onClick={onReintentar}>
            <RotateCw aria-hidden />
            Reintentar
          </Button>
        )}
        <Button asChild variant="outline" size="sm">
          <a href="/entrar" target="_blank" rel="noopener">
            <LogIn aria-hidden />
            Volver a entrar
          </a>
        </Button>
      </div>
    </div>
  );
}

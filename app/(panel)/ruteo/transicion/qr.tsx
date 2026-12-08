"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";

/** El QR de un enlace, dibujado en el navegador (SVG, sin imagen externa): el enlace nunca sale de la pantalla. */
export function CodigoQr({ enlace, etiqueta }: { enlace: string; etiqueta: string }) {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    let vigente = true;
    QRCode.toString(enlace, { type: "svg", margin: 1, width: 168, errorCorrectionLevel: "M" })
      .then((s) => vigente && setSvg(s))
      .catch(() => vigente && setSvg(null));
    return () => {
      vigente = false;
    };
  }, [enlace]);
  if (!svg) return <div className="size-[168px] rounded-lg bg-muted" role="img" aria-label={`${etiqueta} (cargando)`} />;
  // El SVG lo genera la librería a partir del enlace; no lleva HTML de nadie.
  return <div role="img" aria-label={etiqueta} className="size-[168px] overflow-hidden rounded-lg border border-line bg-white" dangerouslySetInnerHTML={{ __html: svg }} />;
}

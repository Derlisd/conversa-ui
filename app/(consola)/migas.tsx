import Link from "next/link";
import { ChevronLeft } from "lucide-react";

/** El «volver» de una pantalla de una empresa: va en el `eyebrow` del `PageHeader`. */
export function Migas({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 transition-colors hover:text-ink">
      <ChevronLeft className="size-3.5" aria-hidden />
      {children}
    </Link>
  );
}

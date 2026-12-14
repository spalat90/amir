import Image from "next/image";
import { PHOTO_INTRINSIC } from "@/shared/ui/photo";


/**
 * A product's picture as Mercado Libre serves it (already sized, so not re-optimized), or an
 * outlined bottle when the product has no listing.
 */
export function ProductPhoto({ url, alt, size }: { url: string | null; alt: string; size: "sm" | "md" | "lg" }) {
  if (!url) {
    return (
      <span className={`photo photo-${size} photo-empty`} aria-hidden="true">
        <svg viewBox="0 0 8 12" width="40%" height="60%" fill="none" stroke="currentColor" strokeWidth="0.7">
          <path d="M3 0.5h2v1.6H3z M2.2 2.6h3.6v1H2.2z M1.2 4.2h5.6a0.7 0.7 0 0 1 0.7 0.7v5.9a0.7 0.7 0 0 1-0.7 0.7H1.2a0.7 0.7 0 0 1-0.7-0.7V4.9a0.7 0.7 0 0 1 0.7-0.7z" />
        </svg>
      </span>
    );
  }
  return <Image className={`photo photo-${size}`} src={url} alt={alt} width={PHOTO_INTRINSIC} height={PHOTO_INTRINSIC} unoptimized />;
}

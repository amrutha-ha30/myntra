"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface ProductImageProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
  imgClassName?: string;
}

export function ProductImage({ src, alt, className, imgClassName }: ProductImageProps) {
  const [failed, setFailed] = React.useState(false);
  const resolved = !src || failed ? "/products/placeholder.svg" : src;

  return (
    <div className={cn("relative overflow-hidden bg-[#f4f1ec]", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={resolved}
        alt={alt}
        loading="lazy"
        onError={() => setFailed(true)}
        className={cn("h-full w-full object-cover object-center", imgClassName)}
      />
    </div>
  );
}

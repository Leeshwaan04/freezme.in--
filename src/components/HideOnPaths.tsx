"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

/** Renders its children everywhere except on the listed paths (e.g. the footer on /join). */
export function HideOnPaths({ paths, children }: { paths: readonly string[]; children: ReactNode }) {
  const pathname = usePathname();
  if (paths.includes(pathname)) return null;
  return <>{children}</>;
}

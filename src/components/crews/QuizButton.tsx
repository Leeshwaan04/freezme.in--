import Link from "next/link";
import { ArrowRight } from "lucide-react";

/** The one primary action on the crews pages: take the quiz. */
export function QuizButton({
  size = "md",
  label = "Take the 2-minute quiz",
  href = "/join",
  className = "",
}: {
  size?: "md" | "lg";
  label?: string;
  href?: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={`group inline-flex items-center justify-center gap-2.5 bg-terracotta-strong font-semibold text-white transition-colors hover:bg-terracotta-hover active:translate-y-px ${
        size === "lg" ? "h-14 px-7 text-base" : "h-12 px-6 text-[15px]"
      } ${className}`}
    >
      {label}
      <ArrowRight className="h-[18px] w-[18px] transition-transform group-hover:translate-x-1" aria-hidden="true" />
    </Link>
  );
}

import React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

interface CareSlotLogoProps {
  className?: string;
  size?: "sm" | "md" | "lg";
  href?: string;
  showText?: boolean;
  textClassName?: string;
}

export function CareSlotLogo({
  className,
  size = "md",
  href,
  showText = true,
  textClassName,
}: CareSlotLogoProps) {
  const iconSizes = {
    sm: "w-7 h-7",
    md: "w-9 h-9",
    lg: "w-11 h-11",
  };

  const textSizes = {
    sm: "text-base",
    md: "text-lg",
    lg: "text-2xl",
  };

  const badge = (
    <div
      className={cn(
        "relative flex items-center justify-center rounded-xl bg-gradient-to-br from-[#1B4965] to-[#13384e] shadow-sm border border-[#62B6CB]/30 shrink-0 group-hover:scale-105 transition-transform",
        iconSizes[size],
        className
      )}
    >
      {/* Custom CareSlot Vector Symbol: Protective C curve + Clinical cross slot + AI pulse */}
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-[70%] h-[70%]"
      >
        {/* Soft background glow */}
        <circle cx="18" cy="18" r="12" fill="#62B6CB" fillOpacity="0.18" />

        {/* Outer stylized "C" for Care */}
        <path
          d="M24 10 C15 7, 7 13, 7 21 C7 28, 16 32, 24 28"
          stroke="#BEE9E8"
          strokeWidth="3"
          strokeLinecap="round"
        />

        {/* Clinical slot cross vertical */}
        <path
          d="M21 11 V25"
          stroke="#62B6CB"
          strokeWidth="3.2"
          strokeLinecap="round"
        />

        {/* Clinical slot horizontal with pulse */}
        <path
          d="M14 18 H18 L20 15 L22 21 L24 18 H28"
          stroke="#FFFFFF"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Glowing AI slot spark dot */}
        <circle cx="28" cy="18" r="1.8" fill="#62B6CB" />
      </svg>
    </div>
  );

  const content = (
    <div className="flex items-center gap-2.5">
      {badge}
      {showText && (
        <span
          className={cn(
            "font-display font-bold text-primary dark:text-white tracking-tight flex items-center gap-1",
            textSizes[size],
            textClassName
          )}
        >
          CareSlot <span className="text-accent font-extrabold">AI</span>
        </span>
      )}
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="flex items-center gap-2.5 group">
        {content}
      </Link>
    );
  }

  return content;
}

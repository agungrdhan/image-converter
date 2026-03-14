import { type ButtonHTMLAttributes, type ReactNode } from "react";

// ---------------------------------------------------------------------------
// Button
// ---------------------------------------------------------------------------

type ButtonVariant = "primary" | "secondary" | "ghost";
type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
}

const buttonVariantStyles: Record<ButtonVariant, string> = {
  primary:
    "bg-[#6C5CE7] text-white hover:bg-[#7d70ea] active:bg-[#5a4bd1] border border-transparent",
  secondary:
    "bg-[#1A1A2E] text-[#F8F9FD] hover:bg-[#2D2D44] active:bg-[#232336] border border-[#2D2D44] hover:border-[#6C5CE7]/40",
  ghost:
    "bg-transparent text-[#A0A0B0] hover:text-[#F8F9FD] hover:bg-[#1A1A2E] active:bg-[#2D2D44] border border-transparent",
};

const buttonSizeStyles: Record<ButtonSize, string> = {
  sm: "h-7 px-3 text-xs rounded-md gap-1.5",
  md: "h-9 px-4 text-sm rounded-lg gap-2",
  lg: "h-11 px-5 text-base rounded-xl gap-2.5",
};

export function Button({
  variant = "primary",
  size = "md",
  disabled,
  className = "",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      disabled={disabled}
      className={[
        "inline-flex items-center justify-center font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6C5CE7] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0A0A0F] select-none",
        buttonVariantStyles[variant],
        buttonSizeStyles[size],
        disabled ? "pointer-events-none opacity-40" : "cursor-pointer",
        className,
      ]
        .join(" ")
        .trim()}
    >
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Badge
// ---------------------------------------------------------------------------

interface BadgeProps {
  label: string;
  className?: string;
}

const formatColors: Record<string, { bg: string; text: string }> = {
  jpeg: { bg: "bg-orange-500/15", text: "text-orange-400" },
  jpg: { bg: "bg-orange-500/15", text: "text-orange-400" },
  png: { bg: "bg-blue-500/15", text: "text-blue-400" },
  webp: { bg: "bg-emerald-500/15", text: "text-emerald-400" },
  avif: { bg: "bg-violet-500/15", text: "text-violet-400" },
  jxl: { bg: "bg-pink-500/15", text: "text-pink-400" },
  qoi: { bg: "bg-yellow-500/15", text: "text-yellow-400" },
  gif: { bg: "bg-sky-500/15", text: "text-sky-400" },
  bmp: { bg: "bg-red-500/15", text: "text-red-400" },
  tiff: { bg: "bg-teal-500/15", text: "text-teal-400" },
  heic: { bg: "bg-indigo-500/15", text: "text-indigo-400" },
};

const fallbackColors = { bg: "bg-zinc-500/15", text: "text-zinc-400" };

export function Badge({ label, className = "" }: BadgeProps) {
  const key = label.toLowerCase();
  const { bg, text } = formatColors[key] ?? fallbackColors;

  return (
    <span
      className={[
        "inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
        bg,
        text,
        className,
      ]
        .join(" ")
        .trim()}
    >
      {label.toUpperCase()}
    </span>
  );
}

// ---------------------------------------------------------------------------
// FormatChip
// ---------------------------------------------------------------------------

interface FormatChipProps {
  format: string;
  selected: boolean;
  onClick: () => void;
  className?: string;
}

export function FormatChip({
  format,
  selected,
  onClick,
  className = "",
}: FormatChipProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        "inline-flex items-center justify-center rounded-lg border px-3 py-1.5 text-xs font-semibold uppercase tracking-wide transition-colors duration-150 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6C5CE7] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0A0A0F]",
        selected
          ? "border-[#6C5CE7] bg-[#6C5CE7]/20 text-[#a99df5]"
          : "border-[#2D2D44] bg-[#1A1A2E] text-[#A0A0B0] hover:border-[#6C5CE7]/50 hover:text-[#F8F9FD]",
        className,
      ]
        .join(" ")
        .trim()}
    >
      {format.toUpperCase()}
    </button>
  );
}

import {
  type ButtonHTMLAttributes,
  type ReactNode,
  useState,
  useRef,
  useEffect,
} from "react";
import { Info } from "lucide-react";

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
    "bg-accent text-white hover:bg-accent-hover active:bg-accent border border-transparent",
  secondary:
    "bg-surface text-primary hover:bg-surface-elevated active:bg-surface border border-surface-elevated hover:border-accent/40",
  ghost:
    "bg-transparent text-secondary hover:text-primary hover:bg-surface active:bg-surface-elevated border border-transparent",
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
        "inline-flex items-center justify-center font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas select-none",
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

const formatColors: Record<string, string> = {
  jpeg: "bg-orange-500/15 text-orange-400",
  jpg:  "bg-orange-500/15 text-orange-400",
  png:  "bg-blue-500/15 text-blue-400",
  webp: "bg-emerald-500/15 text-emerald-400",
  avif: "bg-violet-500/15 text-violet-400",
  jxl:  "bg-pink-500/15 text-pink-400",
  qoi:  "bg-yellow-500/15 text-yellow-400",
  gif:  "bg-sky-500/15 text-sky-400",
  bmp:  "bg-red-500/15 text-red-400",
  tiff: "bg-teal-500/15 text-teal-400",
  heic: "bg-indigo-500/15 text-indigo-400",
};

const fallbackColors = "bg-zinc-500/15 text-zinc-400";

export function Badge({ label, className = "" }: BadgeProps) {
  const colorClasses = formatColors[label.toLowerCase()] ?? fallbackColors;

  return (
    <span
      className={[
        "inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
        colorClasses,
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
  /** Optional tooltip shown on hover/click of the info icon. */
  tooltip?: string;
  className?: string;
}

export function FormatChip({
  format,
  selected,
  onClick,
  tooltip,
  className = "",
}: FormatChipProps) {
  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pinned) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setPinned(false);
      }
    };
    document.addEventListener("click", handleClickOutside);
    return () => document.removeEventListener("click", handleClickOutside);
  }, [pinned]);

  const chipBaseClasses = [
    "inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold uppercase tracking-wide transition-colors duration-150 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas",
    selected
      ? "border-accent bg-accent/20 text-accent-muted"
      : "border-surface-elevated bg-surface text-secondary hover:border-accent/50 hover:text-primary",
    className,
  ]
    .join(" ")
    .trim();

  if (!tooltip) {
    return (
      <button type="button" onClick={onClick} className={chipBaseClasses}>
        {format.toUpperCase()}
      </button>
    );
  }

  const showTooltip = hovered || pinned;

  return (
    <div ref={wrapperRef} className="relative inline-flex">
      <div
        role="button"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onClick();
          }
        }}
        className={chipBaseClasses}
      >
        {format.toUpperCase()}
        <span
          className="relative flex shrink-0"
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setPinned((p) => !p);
            }}
            className="rounded-full p-0.5 text-current opacity-70 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
            aria-label={`Info about ${format}`}
          >
            <Info className="size-3.5" strokeWidth={2} />
          </button>
          {showTooltip && (
            <span
              role="tooltip"
              className="absolute bottom-full left-1/2 z-50 mb-1.5 w-48 -translate-x-1/2 rounded-lg border border-surface-elevated bg-canvas px-2.5 py-2 text-left text-[11px] leading-snug text-secondary shadow-xl normal-case"
            >
              {tooltip}
            </span>
          )}
        </span>
      </div>
    </div>
  );
}

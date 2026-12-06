/** class กลางของคอมโพเนนต์พื้นฐาน — ใช้ได้ทั้งกับ <button>, <a>/<Link> และ server component */

const buttonBase =
  "btn inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-4 py-2 text-sm font-semibold whitespace-nowrap " +
  "disabled:cursor-not-allowed disabled:opacity-55 aria-disabled:cursor-not-allowed aria-disabled:opacity-55";

export const buttonVariants = {
  primary: "bg-primary text-on-primary",
  secondary: "border border-line-strong bg-surface text-ink",
  ghost: "text-ink-2",
  danger: "bg-danger text-on-danger",
} as const;

export const buttonSizes = {
  md: "",
  sm: "min-h-11! px-3! py-1! text-xs! font-medium!" // สูง 44px ตามเกณฑ์ปุ่มสัมผัส,
} as const;

export type ButtonVariant = keyof typeof buttonVariants;
export type ButtonSize = keyof typeof buttonSizes;

export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md", extra = ""): string {
  return `${buttonBase} ${buttonVariants[variant]} ${buttonSizes[size]} ${extra}`.trim();
}

/** ช่องกรอก/เลือก: สูงอย่างน้อย 44px สำหรับนิ้วมือ ขอบเข้มพอ (>= 3:1) */
export const controlClass =
  "block w-full min-h-11 rounded-control border border-line-strong bg-surface px-3 py-2 text-sm text-ink " +
  "placeholder:text-ink-3 disabled:cursor-not-allowed disabled:bg-sunken disabled:text-ink-3 aria-[invalid=true]:border-danger aria-[invalid=true]:border-2";

export const cardClass = "rounded-card border border-line bg-surface p-card shadow-card";

export const badgeTones = {
  neutral: "border-line-strong bg-sunken text-ink-2",
  primary: "border-primary-line bg-primary-soft text-primary-soft-ink",
  success: "border-success-line bg-success-soft text-success-ink",
  warning: "border-warning-line bg-warning-soft text-warning-ink",
  danger: "border-danger-line bg-danger-soft text-danger-ink",
  info: "border-info-line bg-info-soft text-info-ink",
  mark: "border-mark-line bg-mark text-mark-ink",
} as const;

export type BadgeTone = keyof typeof badgeTones;

export function badgeClass(tone: BadgeTone = "neutral", extra = ""): string {
  return `inline-flex items-center gap-1 rounded-pill border px-2.5 py-0.5 text-xs font-semibold ${badgeTones[tone]} ${extra}`.trim();
}

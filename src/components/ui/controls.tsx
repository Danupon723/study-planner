import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { controlClass } from "@/components/ui/styles";

type FieldShellProps = {
  label: string;
  error?: string;
  hint?: string;
};

function describedBy(id: string, error?: string, hint?: string) {
  const ids = [error ? `${id}-error` : null, hint && !error ? `${id}-hint` : null].filter(Boolean);
  return ids.length ? ids.join(" ") : undefined;
}

function Shell({ id, label, error, hint, children }: FieldShellProps & { id: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-xs text-ink-3">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-xs font-medium text-danger-ink">
          {error}
        </p>
      )}
    </div>
  );
}

export function Input({
  label,
  error,
  hint,
  id,
  className = "",
  ...props
}: FieldShellProps & InputHTMLAttributes<HTMLInputElement>) {
  const auto = useId();
  const fieldId = id ?? auto;
  return (
    <Shell id={fieldId} label={label} error={error} hint={hint}>
      <input
        id={fieldId}
        className={`${controlClass} ${className}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(fieldId, error, hint)}
        {...props}
      />
    </Shell>
  );
}

export function Textarea({
  label,
  error,
  hint,
  id,
  className = "",
  ...props
}: FieldShellProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const auto = useId();
  const fieldId = id ?? auto;
  return (
    <Shell id={fieldId} label={label} error={error} hint={hint}>
      <textarea
        id={fieldId}
        rows={4}
        className={`${controlClass} ${className}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(fieldId, error, hint)}
        {...props}
      />
    </Shell>
  );
}

export function Select({
  label,
  error,
  hint,
  id,
  className = "",
  children,
  ...props
}: FieldShellProps & SelectHTMLAttributes<HTMLSelectElement>) {
  const auto = useId();
  const fieldId = id ?? auto;
  return (
    <Shell id={fieldId} label={label} error={error} hint={hint}>
      <select
        id={fieldId}
        className={`${controlClass} ${className}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(fieldId, error, hint)}
        {...props}
      >
        {children}
      </select>
    </Shell>
  );
}

/** ช่องติ๊ก: พื้นที่กดทั้งแถวสูง >= 44px */
export function Checkbox({
  label,
  error,
  id,
  className = "",
  ...props
}: { label: ReactNode; error?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const auto = useId();
  const fieldId = id ?? auto;
  return (
    <div className="space-y-1">
      <label htmlFor={fieldId} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-ink">
        <input
          id={fieldId}
          type="checkbox"
          className={`h-5 w-5 shrink-0 cursor-pointer accent-primary ${className}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${fieldId}-error` : undefined}
          {...props}
        />
        <span>{label}</span>
      </label>
      {error && (
        <p id={`${fieldId}-error`} className="text-xs font-medium text-danger-ink">
          {error}
        </p>
      )}
    </div>
  );
}

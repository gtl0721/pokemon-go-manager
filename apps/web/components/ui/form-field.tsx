import type { ReactNode } from "react";

type FormFieldProps = {
  children: ReactNode;
  description?: string;
  error?: string;
  htmlFor: string;
  label: string;
  required?: boolean;
};

export function FormField({
  children,
  description,
  error,
  htmlFor,
  label,
  required = false,
}: FormFieldProps) {
  return (
    <div className="space-y-2">
      <label
        className="block text-sm font-semibold text-slate-800"
        htmlFor={htmlFor}
      >
        {label}
        {required ? (
          <span aria-hidden="true" className="ml-1 text-red-600">
            *
          </span>
        ) : null}
      </label>
      {children}
      {description ? (
        <p
          className="text-xs leading-5 text-slate-500"
          id={`${htmlFor}-description`}
        >
          {description}
        </p>
      ) : null}
      {error ? (
        <p
          className="text-sm font-medium text-red-700"
          id={`${htmlFor}-error`}
          role="alert"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function getFieldDescription(
  id: string,
  options: { description?: string; error?: string },
): string | undefined {
  const ids = [
    options.description ? `${id}-description` : null,
    options.error ? `${id}-error` : null,
  ].filter((value): value is string => Boolean(value));

  return ids.length > 0 ? ids.join(" ") : undefined;
}

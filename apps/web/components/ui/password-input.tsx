"use client";

import { useState } from "react";
import { FormField, getFieldDescription } from "./form-field";
import { Input } from "./input";

type PasswordInputProps = {
  autoComplete: string;
  description?: string;
  error?: string;
  id: string;
  label: string;
  name: string;
  required?: boolean;
};

export function PasswordInput({
  autoComplete,
  description,
  error,
  id,
  label,
  name,
  required = false,
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <FormField
      description={description}
      error={error}
      htmlFor={id}
      label={label}
      required={required}
    >
      <div className="relative">
        <Input
          aria-describedby={getFieldDescription(id, { description, error })}
          aria-invalid={Boolean(error)}
          autoComplete={autoComplete}
          className="pr-20"
          id={id}
          maxLength={128}
          name={name}
          required={required}
          type={visible ? "text" : "password"}
        />
        <button
          aria-label={visible ? "隱藏密碼" : "顯示密碼"}
          className="absolute inset-y-1 right-1 rounded-lg px-3 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          onClick={() => setVisible((current) => !current)}
          type="button"
        >
          {visible ? "隱藏" : "顯示"}
        </button>
      </div>
    </FormField>
  );
}

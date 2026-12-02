"use client";

import { Controller, ControllerProps, FieldPath, FieldValues } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface FormInputProps<T extends FieldValues> extends Omit<ControllerProps<T>, "name" | "control" | "render"> {
  name: FieldPath<T>;
  label?: string;
  description?: string;
  error?: string;
  inputProps?: React.InputHTMLAttributes<HTMLInputElement>;
}

export function FormInput<T extends FieldValues>({ name, label, description, error, inputProps, ...props }: FormInputProps<T>) {
  return (
    <div className="space-y-1.5" {...props}>
      {label && <Label htmlFor={name}>{label}</Label>}
      <Controller
        name={name}
        render={({ field: { onChange, onBlur, value, ref, ...fieldProps }, fieldState: { invalid } }) => (
          <Input
            id={name}
            ref={ref}
            value={value as string}
            onChange={(e) => onChange(e.target.value)}
            onBlur={onBlur}
            aria-invalid={invalid}
            aria-describedby={error ? `${name}-error` : description ? `${name}-description` : undefined}
            {...fieldProps}
            {...inputProps}
          />
        )}
      />
      {description && !error && <p id={`${name}-description`} className="text-sm text-muted-foreground">{description}</p>}
      {error && <p id={`${name}-error`} className="text-sm text-danger" role="alert">{error}</p>}
    </div>
  );
}
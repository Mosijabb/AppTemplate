"use client";

import { Controller, ControllerProps, FieldPath, FieldValues } from "react-hook-form";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";

interface FormCheckboxProps<T extends FieldValues> extends Omit<ControllerProps<T>, "name" | "control" | "render"> {
  name: FieldPath<T>;
  label: string;
  description?: string;
  error?: string;
  checkboxProps?: Omit<React.ComponentProps<typeof Checkbox>, "checked" | "onCheckedChange" | "id" | "aria-invalid" | "aria-describedby" | "onBlur">;
}

export function FormCheckbox<T extends FieldValues>({ name, label, description, error, checkboxProps, ...props }: FormCheckboxProps<T>) {
  return (
    <div className="space-y-1.5" {...props}>
      <Controller
        name={name}
        render={({ field: { onChange, onBlur, value }, fieldState: { invalid } }) => (
          <div className="flex items-start gap-3">
            <Checkbox
              id={name}
              checked={value as boolean}
              onCheckedChange={(checked) => onChange(checked)}
              onBlur={() => onBlur()}
              aria-invalid={invalid}
              aria-describedby={error ? `${name}-error` : description ? `${name}-description` : undefined}
              {...checkboxProps}
            />
            <Label htmlFor={name} className="mt-1.5 cursor-pointer">
              {label}
            </Label>
          </div>
        )}
      />
      {description && !error && <p id={`${name}-description`} className="text-sm text-muted-foreground">{description}</p>}
      {error && <p id={`${name}-error`} className="text-sm text-danger" role="alert">{error}</p>}
    </div>
  );
}
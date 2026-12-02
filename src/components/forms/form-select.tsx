"use client";

import { Controller, ControllerProps, FieldPath, FieldValues } from "react-hook-form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";

export interface FormOption {
  label: string;
  value: string;
}

interface FormSelectProps<T extends FieldValues> extends Omit<ControllerProps<T>, "name" | "control" | "render"> {
  name: FieldPath<T>;
  label: string;
  description?: string;
  error?: string;
  options: FormOption[];
  placeholder?: string;
  selectProps?: React.ComponentProps<typeof SelectTrigger>;
}

export function FormSelect<T extends FieldValues>({ name, label, description, error, options, placeholder, selectProps, ...props }: FormSelectProps<T>) {
  return (
    <div className="space-y-1.5" {...props}>
      <Controller
        name={name}
        render={({ field: { onChange, onBlur, value }, fieldState: { invalid } }) => (
          <div className="space-y-1.5">
            <Label htmlFor={name}>{label}</Label>
            <Select
              value={value !== undefined && value !== null ? String(value) : undefined}
              onValueChange={(val) => onChange(val)}
            >
              <SelectTrigger id={name} onBlur={onBlur} aria-invalid={invalid} aria-describedby={error ? `${name}-error` : description ? `${name}-description` : undefined} {...selectProps}>
                <SelectValue placeholder={placeholder} />
              </SelectTrigger>
              <SelectContent>
                {options.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {description && !error && <p id={`${name}-description`} className="text-sm text-muted-foreground">{description}</p>}
            {error && <p id={`${name}-error`} className="text-sm text-danger" role="alert">{error}</p>}
          </div>
        )}
      />
    </div>
  );
}

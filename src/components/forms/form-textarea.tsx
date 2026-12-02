"use client";

import { Controller, ControllerProps, FieldPath, FieldValues } from "react-hook-form";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

interface FormTextareaProps<T extends FieldValues> extends Omit<ControllerProps<T>, "name" | "control" | "render"> {
  name: FieldPath<T>;
  label?: string;
  description?: string;
  error?: string;
  textareaProps?: React.TextareaHTMLAttributes<HTMLTextAreaElement>;
}

export function FormTextarea<T extends FieldValues>({ name, label, description, error, textareaProps, ...props }: FormTextareaProps<T>) {
  return (
    <div className="space-y-1.5" {...props}>
      {label && <Label htmlFor={name}>{label}</Label>}
      <Controller
        name={name}
        render={({ field: { onChange, onBlur, value, ref, ...fieldProps }, fieldState: { invalid } }) => (
          <Textarea
            id={name}
            ref={ref}
            value={value as string}
            onChange={(e) => onChange(e.target.value)}
            onBlur={onBlur}
            aria-invalid={invalid}
            aria-describedby={error ? `${name}-error` : description ? `${name}-description` : undefined}
            {...fieldProps}
            {...textareaProps}
          />
        )}
      />
      {description && !error && <p id={`${name}-description`} className="text-sm text-muted-foreground">{description}</p>}
      {error && <p id={`${name}-error`} className="text-sm text-danger" role="alert">{error}</p>}
    </div>
  );
}
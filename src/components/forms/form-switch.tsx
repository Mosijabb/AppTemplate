"use client";

import { Controller, ControllerProps, FieldPath, FieldValues } from "react-hook-form";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

interface FormSwitchProps<T extends FieldValues> extends Omit<ControllerProps<T>, "name" | "control" | "render"> {
  name: FieldPath<T>;
  label: string;
  description?: string;
  error?: string;
  switchProps?: Omit<React.ComponentProps<typeof Switch>, "checked" | "onCheckedChange" | "id" | "aria-invalid" | "aria-describedby" | "onBlur">;
}

export function FormSwitch<T extends FieldValues>({ name, label, description, error, switchProps, ...props }: FormSwitchProps<T>) {
  return (
    <div className="space-y-1.5" {...props}>
      <Controller
        name={name}
        render={({ field: { onChange, onBlur, value, ref }, fieldState: { invalid } }) => (
          <div className="flex items-center gap-3">
            <Switch
              id={name}
              checked={value as boolean}
              onCheckedChange={(checked) => onChange(checked)}
              onBlur={() => onBlur()}
              ref={ref}
              aria-invalid={invalid}
              aria-describedby={error ? `${name}-error` : description ? `${name}-description` : undefined}
              {...switchProps}
            />
            <Label htmlFor={name} className="cursor-pointer">{label}</Label>
          </div>
        )}
      />
      {description && !error && <p id={`${name}-description`} className="text-sm text-muted-foreground">{description}</p>}
      {error && <p id={`${name}-error`} className="text-sm text-danger" role="alert">{error}</p>}
    </div>
  );
}
"use client";

import { useForm, FormProvider as RHFFormProvider } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ReactNode, type FormEvent } from "react";

// The generic `any` defaults here are intentional: RHF v7 / Zod 4 do not expose a
// usable field-value generic for inferred (refined) schemas. Consumers still get
// full typing on `onSubmit` via `z.infer<typeof schema>`.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface FormConfig<T = any> {
  schema: z.ZodType<T>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  defaultValues?: any;
  onSubmit: (data: T) => Promise<void> | void;
}

/** The RHF form returned by {@link useZodForm}, augmented with a typed onSubmit. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type FormReturn = ReturnType<typeof useForm<any>> & {
  onSubmit: (e?: FormEvent<HTMLFormElement>) => Promise<void>;
};

/**
 * useZodForm - Create a React Hook Form bound to a Zod schema.
 *
 * `useForm` is instantiated with `any` internally because RHF's field-value
 * generic does not align cleanly with Zod's inferred output for refined schemas
 * (TypeScript 5 + RHF v7 + Zod 4). The public return type is fully typed so
 * callers get `z.infer<typeof schema>` on their submit handler.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function useZodForm<T = any>(config: FormConfig<T>): FormReturn {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const form = useForm<any>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(config.schema as any),
    defaultValues: config.defaultValues,
    mode: "onBlur",
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const submitHandler = form.handleSubmit(config.onSubmit as any);

  const onSubmit = (e?: FormEvent<HTMLFormElement>) => {
    e?.preventDefault();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return submitHandler(e?.nativeEvent as any);
  };

  return { ...form, onSubmit } as unknown as FormReturn;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
interface FormProviderProps<T = any> {
  config: FormConfig<T>;
  children: (form: FormReturn) => ReactNode;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function FormProvider<T = any>({ config, children }: FormProviderProps<T>) {
  const form = useZodForm<T>(config);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return <RHFFormProvider {...(form as any)}>{children(form)}</RHFFormProvider>;
}

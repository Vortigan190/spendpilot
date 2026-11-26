"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { signUp, type SignUpState } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function SignUpForm() {
  const t = useTranslations("auth");
  const [state, action, pending] = useActionState<SignUpState, FormData>(signUp, {});
  const field = (name: "name" | "email" | "company", label: string, props: React.ComponentProps<typeof Input>) => (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} defaultValue={state.values?.[name]} aria-invalid={!!state.errors?.[name]} {...props} />
      {state.errors?.[name] && (
        <p className="text-xs text-destructive" role="alert">
          {state.errors[name]}
        </p>
      )}
    </div>
  );

  return (
    <form action={action} className="space-y-4" noValidate>
      {field("name", t("yourName"), { autoComplete: "name", required: true, maxLength: 80 })}
      {field("email", t("workEmail"), { type: "email", autoComplete: "email", required: true, maxLength: 200 })}
      {field("company", t("companyName"), { autoComplete: "organization", required: true, maxLength: 80, placeholder: "Acme Corp" })}
      <Button type="submit" disabled={pending} className="h-10 w-full">
        {pending ? t("creating") : t("createWorkspace")}
      </Button>
    </form>
  );
}

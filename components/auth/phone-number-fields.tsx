"use client";

import { AUTH_INPUT_CLASS, AuthField } from "@/components/auth/auth-page-shell";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import {
  CALLING_CODES,
  callingCodeByIso,
  callingCodeOptionLabel,
  DEFAULT_CALLING_ISO,
} from "@/lib/auth/calling-codes";
import { PHONE_INPUT_HINT, nationalPhoneDigits } from "@/lib/auth/phone";
import { cn } from "@/lib/utils";

export function PhoneNumberFields({
  countryIso,
  onCountryIsoChange,
  nationalNumber,
  onNationalNumberChange,
  required = true,
  disabled,
  id = "phone",
  variant = "auth",
}: {
  countryIso: string;
  onCountryIsoChange: (iso: string) => void;
  nationalNumber: string;
  onNationalNumberChange: (digits: string) => void;
  required?: boolean;
  disabled?: boolean;
  id?: string;
  variant?: "auth" | "plain";
}) {
  const country = callingCodeByIso(countryIso || DEFAULT_CALLING_ISO);
  const fields = (
    <div className="flex gap-2">
      <label className="sr-only" htmlFor={`${id}-country`}>
        Country
      </label>
      <Select
        value={country.iso}
        disabled={disabled}
        onValueChange={(nextIso) => {
          const next = callingCodeByIso(nextIso);
          onCountryIsoChange(next.iso);
          onNationalNumberChange(nationalPhoneDigits(nationalNumber, next.nationalLength));
        }}
      >
        <SelectTrigger
          id={`${id}-country`}
          aria-label="Country calling code"
          className={cn(
            AUTH_INPUT_CLASS,
            "h-auto w-[5.25rem] shrink-0 gap-1 px-2.5 shadow-none [&>span]:line-clamp-none"
          )}
        >
          <span className="tabular-nums">+{country.dial}</span>
        </SelectTrigger>
        <SelectContent position="popper" className="z-[80] min-w-[18rem] max-h-72">
          {CALLING_CODES.map((row) => (
            <SelectItem key={row.iso} value={row.iso}>
              {callingCodeOptionLabel(row)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <input
        id={id}
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        required={required}
        disabled={disabled}
        maxLength={country.nationalLength}
        placeholder={country.iso === "US" ? "555 123 4567" : "Local number"}
        value={nationalNumber}
        onChange={(event) =>
          onNationalNumberChange(nationalPhoneDigits(event.target.value, country.nationalLength))
        }
        className={cn(AUTH_INPUT_CLASS, "min-w-0 flex-1")}
      />
    </div>
  );

  if (variant === "plain") {
    return (
      <div className="space-y-1.5">
        {fields}
        <p className="text-[12px] leading-relaxed text-foreground/50">{PHONE_INPUT_HINT}</p>
      </div>
    );
  }

  return (
    <AuthField label="Phone" htmlFor={id} required={required} hint={PHONE_INPUT_HINT}>
      {fields}
    </AuthField>
  );
}

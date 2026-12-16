"use client";

import Image from "next/image";
import { Check } from "lucide-react";
import { AVATAR_OPTIONS } from "@/lib/avatars";
import { cn } from "@/lib/utils";

interface AvatarPickerProps {
  value: string | null | undefined;
  onChange: (url: string) => void;
  label?: string;
  helperText?: string;
  error?: string;
}

/**
 * Accessible radio-group selector for choosing one of the preset PECConnect avatars.
 */
export function AvatarPicker({
  value,
  onChange,
  label = "Choose an avatar",
  helperText = "Pick one of these profile avatars. You can change it anytime in Settings.",
  error,
}: Readonly<AvatarPickerProps>) {
  return (
    <fieldset className="avatar-picker-fieldset">
      <legend>{label}</legend>
      {helperText && <p className="form-help avatar-picker-help">{helperText}</p>}
      <div className="avatar-picker-grid" role="radiogroup" aria-label={label}>
        {AVATAR_OPTIONS.map((option) => {
          const selected = value === option.url;
          return (
            <button
              key={option.url}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(option.url)}
              className={cn("avatar-option-card", selected && "avatar-option-selected")}
            >
              <span className="avatar-option-thumb">
                <Image
                  src={option.url}
                  alt={option.label}
                  width={68}
                  height={68}
                  unoptimized
                  className="avatar-option-img"
                />
                {selected && (
                  <span className="avatar-option-check" aria-hidden="true">
                    <Check size={12} strokeWidth={3} />
                  </span>
                )}
              </span>
              <span className="avatar-option-label">{option.label}</span>
            </button>
          );
        })}
      </div>
      {error && <small className="field-error" role="alert">{error}</small>}
    </fieldset>
  );
}

"use client";

import Image from "next/image";
import { useState } from "react";
import { cn } from "@/lib/utils";

function initials(name: string | null | undefined): string {
  return name?.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "P";
}

interface MemberAvatarProps {
  src: string | null | undefined;
  name: string | null | undefined;
  size?: number;
  className?: string;
}

/**
 * Renders a member's chosen avatar image with a clean initials fallback
 * when no image is set or if an external image fails to load.
 */
export function MemberAvatar({
  src,
  name,
  size = 40,
  className,
}: Readonly<MemberAvatarProps>) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const usableSrc = src && failedSrc !== src ? src : null;

  if (usableSrc) {
    return (
      <span
        className={cn("member-avatar-frame", className)}
        style={{ width: size, height: size }}
      >
        <Image
          src={usableSrc}
          alt={name ? `${name} avatar` : "Member avatar"}
          width={size}
          height={size}
          unoptimized
          onError={() => setFailedSrc(usableSrc)}
          className="member-avatar-img"
        />
      </span>
    );
  }

  return (
    <span
      className={cn("avatar-large", className)}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}

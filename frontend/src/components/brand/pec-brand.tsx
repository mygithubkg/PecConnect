import Image from "next/image";
import Link from "next/link";
import pecLogoDark from "../../../public/pec-logo-dark.png";
import pecLogoLight from "../../../public/pec-logo-light.png";
import { cn } from "@/lib/utils";

interface PecOfficialLogoProps {
  height?: number;
  className?: string;
  priority?: boolean;
  forceDarkSurface?: boolean;
}

/**
 * Official Punjab Engineering College (Chandigarh) logo with theme-aware
 * transparent light and dark variants (no enclosing box).
 */
export function PecOfficialLogo({
  height = 44,
  className,
  priority = false,
  forceDarkSurface = false,
}: Readonly<PecOfficialLogoProps>) {
  const width = Math.round((height * 615) / 220);

  if (forceDarkSurface) {
    return (
      <Image
        src={pecLogoDark}
        alt="Punjab Engineering College, Chandigarh"
        priority={priority}
        style={{ height: `${height}px`, width: `${width}px` }}
        className={cn("pec-logo-img", className)}
      />
    );
  }

  return (
    <span className={cn("pec-logo-pair", className)}>
      <Image
        src={pecLogoLight}
        alt="Punjab Engineering College, Chandigarh"
        priority={priority}
        style={{ height: `${height}px`, width: `${width}px` }}
        className="pec-logo-img pec-logo-light"
      />
      <Image
        src={pecLogoDark}
        alt="Punjab Engineering College, Chandigarh"
        priority={priority}
        style={{ height: `${height}px`, width: `${width}px` }}
        className="pec-logo-img pec-logo-dark"
      />
    </span>
  );
}

interface PecCrestLogoProps {
  size?: number;
  className?: string;
}

/**
 * Compact square PEC monogram emblem for narrow icon-only rail states.
 */
export function PecCrestLogo({ size = 34, className }: Readonly<PecCrestLogoProps>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={cn("pec-crest-svg", className)}
    >
      <path d="M27 18.5L40 12.5L42.5 18L29.5 24Z" fill="#C63228" />
      <text
        x="32"
        y="43.5"
        textAnchor="middle"
        fontFamily="var(--font-geist-sans), system-ui, sans-serif"
        fontSize="21"
        fontWeight="900"
        letterSpacing="0.5"
        fill="#EAB83B"
      >
        PEC
      </text>
      <text
        x="32"
        y="54"
        textAnchor="middle"
        fontFamily="var(--font-geist-sans), system-ui, sans-serif"
        fontSize="6"
        fontWeight="800"
        letterSpacing="0.9"
        fill="currentColor"
      >
        SINCE 1921
      </text>
    </svg>
  );
}

interface PecBrandLockupProps {
  href?: string;
  size?: "md" | "lg";
  subtitle?: string;
  className?: string;
  showMotto?: boolean;
  forceDarkSurface?: boolean;
}

/**
 * Full institutional brand lockup for signed-out, legal, and onboarding gate surfaces.
 */
export function PecBrandLockup({
  href,
  size = "md",
  subtitle = "Punjab Engineering College, Chandigarh",
  className,
  showMotto = false,
  forceDarkSurface = false,
}: Readonly<PecBrandLockupProps>) {
  const logoHeight = size === "lg" ? 48 : 36;
  const content = (
    <>
      <PecOfficialLogo height={logoHeight} priority={size === "lg"} forceDarkSurface={forceDarkSurface} />
      <span className="pec-brand-copy">
        <strong>PECConnect</strong>
        <small>{subtitle}</small>
        {showMotto && <span className="pec-brand-motto">Official Campus &amp; Alumni Portal</span>}
      </span>
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        className={cn("brand-lockup", size === "lg" && "brand-lockup-lg", className)}
        aria-label="PECConnect — Punjab Engineering College, Chandigarh"
      >
        {content}
      </Link>
    );
  }

  return (
    <span className={cn("brand-lockup", size === "lg" && "brand-lockup-lg", className)}>
      {content}
    </span>
  );
}

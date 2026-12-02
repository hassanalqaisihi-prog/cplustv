import { useState } from "react";

/**
 * Deterministic color avatar utilities.
 * Given the same name string, always returns the same HSL hue/saturation so
 * each member keeps a consistent identity color across comments and the profile.
 */

// Prime-based hash → stable numeric result
function nameHash(name: string): number {
  let h = 5381;
  const str = (name || "؟").trim().toLowerCase();
  for (let i = 0; i < str.length; i++) {
    h = (h * 33 + str.charCodeAt(i)) >>> 0;
  }
  return h;
}

/** Returns a stable CSS color (HSL via OKLCH-friendly hsl() string) for a name. */
export function avatarColor(name: string): string {
  const h = nameHash(name);
  const hue = h % 360; // full hue wheel
  const sat = 55 + (h % 25); // 55–79%
  const light = 36 + (h % 14); // 36–49% — readable on both dark & light surfaces
  return `hsl(${hue} ${sat}% ${light}%)`;
}

/** First visual character of a name (handles Arabic/English). */
export function avatarInitial(name: string): string {
  const trimmed = (name || "").trim();
  if (!trimmed) return "؟";
  return Array.from(trimmed)[0]!.toUpperCase();
}

interface AvatarCircleProps {
  name: string;
  src?: string | null;
  size?: number; // px
  className?: string;
}

/** Circular uploaded avatar with a stable letter fallback for missing or failed images. */
export function AvatarCircle({ name, src, size = 32, className = "" }: AvatarCircleProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const showImage = Boolean(src && !imageFailed);
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white select-none ${className}`}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(12, Math.round(size * 0.48)),
        backgroundColor: avatarColor(name),
        lineHeight: 1,
      }}
      aria-hidden="true"
    >
      {showImage ? (
        <img
          src={src!}
          alt=""
          className="h-full w-full rounded-full object-cover"
          onError={() => setImageFailed(true)}
        />
      ) : (
        avatarInitial(name)
      )}
    </span>
  );
}

/** شارة توثيق: gold = الحساب الرسمي للقناة، blue = مستخدم موثّق بطلب. */
export type BadgeKind = "gold" | "blue" | "none";

export function VerifiedBadge({ kind, size = 14, className = "" }: { kind: BadgeKind; size?: number; className?: string }) {
  if (kind === "none") return null;
  return (
    <span
      className={`inline-flex items-center justify-center rounded-full ${className}`}
      style={{
        width: size,
        height: size,
        backgroundColor: kind === "gold" ? "#FFD015" : "#3B82F6",
        lineHeight: 1,
      }}
      title={kind === "gold" ? "الحساب الرسمي لقناة سي بلس الفضائية" : "حساب موثّق"}
      aria-label={kind === "gold" ? "توثيق رسمي" : "توثيق"}
    >
      <svg width={Math.round(size * 0.66)} height={Math.round(size * 0.66)} viewBox="0 0 24 24" fill="none">
        <path
          d="M5 13l4 4L19 7"
          stroke={kind === "gold" ? "#222590" : "#FFFFFF"}
          strokeWidth={3.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

"use client";

interface ModifierBadgeProps {
  label: string;
}

export function ModifierBadge({ label }: ModifierBadgeProps) {
  return (
    <span className="inline-flex items-center rounded-md border border-red-500/40 bg-red-500/20 px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-red-300">
      {label}
    </span>
  );
}

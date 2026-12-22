import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Single-line date + time for dense table rows */
export function formatTableDateTime(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value
  // Node writes "PM" and Chrome "pm" for en-IN; React rejects the mismatch.
  return date
    .toLocaleString("en-IN", {
      dateStyle: "short",
      timeStyle: "short",
      timeZone: "Asia/Kolkata",
    })
    .replace(/[ap]m$/i, (period) => period.toUpperCase())
}

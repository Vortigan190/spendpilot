import { normalizeToolName } from "@/server/services/duplicate-detector";
import type { Detection } from "./types";

/**
 * One detection per service: the most recent email wins (latest price and
 * renewal date); confidence is the best seen across that service's emails.
 */
export function groupDetections(detections: Detection[]): Detection[] {
  const byService = new Map<string, Detection>();
  for (const d of detections) {
    const key = normalizeToolName(d.serviceName);
    const current = byService.get(key);
    if (!current) {
      byService.set(key, d);
      continue;
    }
    const latest = d.emailDate > current.emailDate ? d : current;
    byService.set(key, { ...latest, confidence: Math.max(d.confidence, current.confidence) });
  }
  return [...byService.values()].sort((a, b) => b.confidence - a.confidence);
}

/** Drop services the org already tracks, or that someone rejected before. */
export function filterKnown(detections: Detection[], knownNames: string[]): Detection[] {
  const known = new Set(knownNames.map(normalizeToolName));
  return detections.filter((d) => !known.has(normalizeToolName(d.serviceName)));
}

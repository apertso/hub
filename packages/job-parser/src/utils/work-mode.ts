import type { JobWorkMode } from "../types.js";

/**
 * Maps an ATS workplace-type enum to a work mode: Ashby sends "OnSite", "Hybrid" or "Remote",
 * Lever sends "onsite", "hybrid", "remote" or "unspecified". These are fixed API values, not
 * posting text, so the match does not depend on the posting's language.
 */
export function workModeFromWorkplaceType(value: string): JobWorkMode | undefined {
  const key = value.toLowerCase().replace(/[^a-z]/g, "");
  if (key === "remote" || key === "hybrid" || key === "onsite") {
    return key;
  }
  return undefined;
}

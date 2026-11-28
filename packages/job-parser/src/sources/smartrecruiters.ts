import { requestSignal } from "../utils/abort.js";
import { JobParserError, type JobWorkMode, type ParsedJobFields } from "../types.js";
import {
  extractCompanyFromText,
  extractLocationFromText,
  extractSalaryFromText,
  extractTitleFromText,
  extractVacancyTextFromHtml,
  fallbackVacancyTextFromHtml,
  isVacancyTextTooShort,
} from "../utils/text.js";
import { parseSmartRecruitersJobTarget } from "../utils/url.js";

const FETCH_TIMEOUT_MS = 15_000;
const API_ROOT = "https://api.smartrecruiters.com/v1/companies";
// The order the posting page shows its sections in.
const SECTION_KEYS = ["companyDescription", "jobDescription", "qualifications", "additionalInformation"];

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function readString(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  return typeof value === "string" ? value.trim() : "";
}

function readDescription(payload: Record<string, unknown>): string {
  const sections = asRecord(asRecord(payload.jobAd).sections);
  const html = SECTION_KEYS.map((key) => {
    const section = asRecord(sections[key]);
    const title = readString(section, "title");
    const text = readString(section, "text");
    return text ? `${title ? `<h2>${title}</h2>` : ""}${text}` : "";
  }).join("");
  return html ? extractVacancyTextFromHtml(html) || fallbackVacancyTextFromHtml(html) : "";
}

/**
 * SmartRecruiters marks the location type with two booleans. The posting page shows "remote",
 * "hybrid", or "on_site" when both are false, so on-site is read only when both are present.
 */
function readWorkMode(location: Record<string, unknown>): JobWorkMode | undefined {
  if (location.remote === true) return "remote";
  if (location.hybrid === true) return "hybrid";
  if (location.remote === false && location.hybrid === false) return "onsite";
  return undefined;
}

function readLocation(location: Record<string, unknown>, workMode: JobWorkMode | undefined): string {
  // fullLocation joins city, region and country with commas and keeps empty or repeated parts,
  // as in "Bulgaria, , Bulgaria".
  const parts = new Map<string, string>();
  const fullLocation = readString(location, "fullLocation");
  const values = fullLocation ? fullLocation.split(",") : ["city", "region", "country"].map((key) => readString(location, key));
  for (const value of values) {
    const part = value.trim();
    if (part && !parts.has(part.toLowerCase())) {
      parts.set(part.toLowerCase(), part);
    }
  }
  const place = [...parts.values()].join(", ");
  if (workMode !== "remote") return place;
  return place ? `${place} / Remote` : "Remote";
}

function readSalary(payload: Record<string, unknown>): string {
  const compensation = asRecord(payload.compensation);
  const currency = readString(compensation, "currency");
  const period = readString(compensation, "period").toLowerCase();
  const amounts = [compensation.min, compensation.max]
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value))
    .map((value) => [currency, String(value)].filter(Boolean).join(" "));
  if (amounts.length === 0) return "";
  return [...new Set(amounts)].join(" - ") + (period ? ` - ${period}` : "");
}

export async function fetchSmartRecruitersJob(url: string, signal?: AbortSignal): Promise<ParsedJobFields> {
  const target = parseSmartRecruitersJobTarget(url);
  if (!target) {
    throw new JobParserError("SMARTRECRUITERS_TARGET_NOT_FOUND", "SmartRecruiters company or posting id was not found.");
  }

  const apiUrl = `${API_ROOT}/${encodeURIComponent(target.company)}/postings/${encodeURIComponent(target.postingId)}`;
  const response = await fetch(apiUrl, {
    headers: { Accept: "application/json" },
    signal: requestSignal(FETCH_TIMEOUT_MS, signal),
  });
  if (!response.ok) {
    throw new JobParserError("SMARTRECRUITERS_HTTP_ERROR", `SmartRecruiters API returned HTTP ${response.status}.`);
  }

  const payload = asRecord(await response.json());
  const text = readDescription(payload);
  if (isVacancyTextTooShort(text)) {
    throw new JobParserError("SMARTRECRUITERS_DESCRIPTION_MISSING", "SmartRecruiters job description is missing or too short.");
  }

  const location = asRecord(payload.location);
  const workMode = readWorkMode(location);
  const company = asRecord(payload.company);

  return {
    companyName: readString(company, "name") || readString(company, "identifier") || extractCompanyFromText(text),
    positionTitle: readString(payload, "name") || extractTitleFromText(text),
    salary: readSalary(payload) || extractSalaryFromText(text),
    location: readLocation(location, workMode) || extractLocationFromText(text),
    jobDescription: text,
    ...(workMode ? { workMode } : {}),
    warnings: [],
  };
}

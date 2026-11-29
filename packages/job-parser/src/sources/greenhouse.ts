import { requestSignal } from "../utils/abort.js";
import { JobParserError, type ApplicationQuestion, type ParsedJobFields } from "../types.js";
import { asRecord, buildApplicationQuestions } from "../utils/questions.js";
import {
  decodeHtmlEntities,
  extractCompanyFromText,
  extractLocationFromText,
  extractSalaryFromText,
  extractTitleFromText,
  extractVacancyTextFromHtml,
  fallbackVacancyTextFromHtml,
  normalizeWhitespace,
  isVacancyTextTooShort,
} from "../utils/text.js";
import { normalizeHostname, parseGreenhouseJobTarget, type GreenhouseJobTarget } from "../utils/url.js";

const FETCH_TIMEOUT_MS = 15_000;

function readString(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  return typeof value === "string" ? value.trim() : "";
}

function stringifyMetadataValue(value: unknown): string {
  if (typeof value === "string") {
    return normalizeWhitespace(value);
  }

  if (typeof value === "number") {
    return String(value);
  }

  if (Array.isArray(value)) {
    return value
      .map((item) => stringifyMetadataValue(item))
      .filter(Boolean)
      .join(", ");
  }

  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    for (const key of ["label", "name", "value"]) {
      const nested = stringifyMetadataValue(record[key]);
      if (nested) {
        return nested;
      }
    }
  }

  return "";
}

function readLocation(payload: Record<string, unknown>): string {
  return stringifyMetadataValue(payload.location);
}

function readSalary(payload: Record<string, unknown>): string {
  for (const key of ["salary", "salary_range", "pay_range", "compensation"]) {
    const value = stringifyMetadataValue(payload[key]);
    if (value) {
      return value;
    }
  }

  const metadata = payload.metadata;
  if (!Array.isArray(metadata)) {
    return "";
  }

  for (const item of metadata) {
    if (!item || typeof item !== "object") {
      continue;
    }

    const record = item as Record<string, unknown>;
    const name = stringifyMetadataValue(record.name).toLowerCase();
    if (!/\b(salary|compensation|pay)\b/.test(name)) {
      continue;
    }

    const value = stringifyMetadataValue(record.value);
    if (value) {
      return value;
    }
  }

  return "";
}

// Compliance, demographic and applicant-location blocks live under other keys and are skipped.
function readQuestions(payload: Record<string, unknown>): ApplicationQuestion[] {
  const questions = payload.questions;
  if (!Array.isArray(questions)) {
    return [];
  }
  return buildApplicationQuestions(questions.map((item) => {
    const record = asRecord(item) ?? {};
    const fields = Array.isArray(record.fields) ? record.fields : [];
    const options = fields.flatMap((field) => {
      const values = asRecord(field)?.values;
      return Array.isArray(values) ? values.map((value) => asRecord(value)?.label) : [];
    });
    return { label: record.label, required: record.required, options };
  }));
}

async function requestBoardJob(boardToken: string, jobId: string, signal?: AbortSignal): Promise<Response> {
  const apiUrl = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(boardToken)}/jobs/${encodeURIComponent(jobId)}`;
  return fetch(`${apiUrl}?questions=true`, {
    headers: {
      Accept: "application/json",
    },
    signal: requestSignal(FETCH_TIMEOUT_MS, signal),
  });
}

async function fetchBoardJob(boardToken: string, jobId: string, signal?: AbortSignal): Promise<Record<string, unknown>> {
  const response = await requestBoardJob(boardToken, jobId, signal);
  if (!response.ok) {
    throw new JobParserError("GREENHOUSE_HTTP_ERROR", `Greenhouse API returned HTTP ${response.status}.`);
  }
  return await response.json() as Record<string, unknown>;
}

function absoluteUrlHost(payload: Record<string, unknown>): string {
  try {
    return normalizeHostname(new URL(readString(payload, "absolute_url")).hostname);
  } catch {
    return "";
  }
}

// The board token is a guess here, so a miss says nothing about whether the job still exists.
async function fetchCareerSiteJob(
  target: GreenhouseJobTarget,
  careerSiteHost: string,
  signal?: AbortSignal,
): Promise<Record<string, unknown>> {
  for (const boardToken of target.boardTokens) {
    const response = await requestBoardJob(boardToken, target.jobId, signal);
    if (!response.ok) {
      continue;
    }
    const payload = await response.json() as Record<string, unknown>;
    if (absoluteUrlHost(payload) === careerSiteHost) {
      return payload;
    }
  }
  throw new JobParserError(
    "GREENHOUSE_TARGET_NOT_FOUND",
    `No Greenhouse board for ${careerSiteHost} lists job ${target.jobId}.`,
  );
}

export async function fetchGreenhouseJob(url: string, signal?: AbortSignal): Promise<ParsedJobFields> {
  const target = parseGreenhouseJobTarget(url);
  if (!target) {
    throw new JobParserError("GREENHOUSE_TARGET_NOT_FOUND", "Greenhouse board token or job id was not found.");
  }

  const payload = target.careerSiteHost
    ? await fetchCareerSiteJob(target, target.careerSiteHost, signal)
    : await fetchBoardJob(target.boardTokens[0], target.jobId, signal);
  const content = decodeHtmlEntities(readString(payload, "content"));
  const text = extractVacancyTextFromHtml(content) || fallbackVacancyTextFromHtml(content);
  if (isVacancyTextTooShort(text)) {
    throw new JobParserError("GREENHOUSE_DESCRIPTION_MISSING", "Greenhouse job description is missing or too short.");
  }

  return {
    companyName: readString(payload, "company_name") || extractCompanyFromText(text),
    positionTitle: readString(payload, "title") || extractTitleFromText(text),
    salary: readSalary(payload) || extractSalaryFromText(text),
    location: readLocation(payload) || extractLocationFromText(text),
    jobDescription: text,
    applicationQuestions: readQuestions(payload),
    warnings: [],
  };
}

import { setTimeout as sleep } from "node:timers/promises";
import * as cheerio from "cheerio";

import { extractJobFieldsWithOpenRouter } from "../llm/openrouter.js";
import { requestSignal } from "../utils/abort.js";
import { JobParserError, type ParsedJobFields } from "../types.js";
import { isVacancyTextTooShort } from "../utils/text.js";
import { linkedInPostUrl, parseLinkedInPostTarget } from "../utils/url.js";

const FETCH_TIMEOUT_MS = 15_000;
// LinkedIn rate-limits datacenter IPs per request; a 429 is usually followed by a 200.
const RETRY_BACKOFF_MS = [300, 800, 1_500];

const FETCH_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
};

function cleanPostText(value: string): string {
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/ /g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function readJsonLdArticleBody(value: unknown): string {
  if (Array.isArray(value)) {
    for (const item of value) {
      const body = readJsonLdArticleBody(item);
      if (body) return body;
    }
    return "";
  }
  if (!value || typeof value !== "object") {
    return "";
  }
  const record = value as Record<string, unknown>;
  if (typeof record.articleBody === "string" && record.articleBody.trim()) {
    return record.articleBody;
  }
  return readJsonLdArticleBody(record["@graph"]);
}

/**
 * The text of the post itself, without comments or page chrome. Public post pages carry it in
 * `SocialMediaPosting.articleBody`; the visible commentary block is the fallback.
 */
export function extractLinkedInPostText(html: string): string {
  const $ = cheerio.load(html);
  for (const script of $('script[type="application/ld+json"]').toArray()) {
    try {
      const body = readJsonLdArticleBody(JSON.parse($(script).text()));
      if (body) {
        return cleanPostText(body);
      }
    } catch {
      // A malformed block does not hide the commentary fallback.
    }
  }
  return cleanPostText($('[data-test-id="main-feed-activity-card__commentary"]').first().text());
}

async function fetchPostPage(url: string, signal?: AbortSignal): Promise<string> {
  for (let attempt = 0; ; attempt += 1) {
    const response = await fetch(url, {
      headers: FETCH_HEADERS,
      signal: requestSignal(FETCH_TIMEOUT_MS, signal),
    });
    if (response.ok) {
      return response.text();
    }
    const backoff = RETRY_BACKOFF_MS[attempt];
    if (!(response.status === 429 || response.status >= 500) || backoff === undefined) {
      throw new JobParserError(
        "LINKEDIN_POST_HTTP_ERROR",
        `LinkedIn post page returned HTTP ${response.status} after ${attempt + 1} attempt(s).`,
        response.status,
      );
    }
    await response.body?.cancel();
    await sleep(backoff, undefined, { signal });
  }
}

export async function fetchLinkedInPostJob(url: string, signal?: AbortSignal): Promise<ParsedJobFields> {
  const target = parseLinkedInPostTarget(url);
  if (!target) {
    throw new JobParserError("LINKEDIN_POST_URL_INVALID", "LinkedIn URL does not point at a post.");
  }

  const jobDescription = extractLinkedInPostText(await fetchPostPage(linkedInPostUrl(target), signal));
  if (isVacancyTextTooShort(jobDescription)) {
    // A private or deleted post redirects to the sign-up page, which has no post text.
    throw new JobParserError(
      "LINKEDIN_POST_TEXT_MISSING",
      "LinkedIn post text was not found. The post may be private or deleted.",
    );
  }

  // A post is free text, so the model reads the job fields. The post stays the description:
  // it is the whole vacancy, and a rewrite could drop parts of it.
  try {
    const fields = await extractJobFieldsWithOpenRouter(jobDescription, signal);
    return { ...fields, jobDescription };
  } catch (error) {
    if (signal?.aborted) {
      throw error;
    }
    const message = error instanceof Error ? error.message : String(error);
    return {
      companyName: "",
      positionTitle: "",
      salary: "",
      location: "",
      jobDescription,
      warnings: [`Job fields could not be read from the LinkedIn post: ${message}`],
    };
  }
}

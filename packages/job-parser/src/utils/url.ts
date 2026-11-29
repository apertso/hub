import { JobParserError, type JobParseSource } from "../types.js";

export type GreenhouseJobTarget = {
  /** Board tokens to try in order. Custom career sites carry no token, so it is guessed from the host. */
  boardTokens: string[];
  jobId: string;
  /** Set for custom career sites: the API answer must name a job on this host. */
  careerSiteHost?: string;
};

export type LeverJobTarget = {
  site: string;
  postingId: string;
  apiBase: string;
};

export type AshbyJobTarget = {
  boardToken: string;
  jobId: string;
};

export type SmartRecruitersJobTarget = {
  company: string;
  postingId: string;
};

function isLinkedInHost(hostname: string): boolean {
  const normalized = hostname.toLowerCase();
  return normalized === "linkedin.com" || normalized.endsWith(".linkedin.com");
}

function isGreenhouseHost(hostname: string): boolean {
  return [
    "boards.greenhouse.io",
    "boards.eu.greenhouse.io",
    "job-boards.greenhouse.io",
    "job-boards.eu.greenhouse.io",
  ].includes(hostname.toLowerCase());
}

function isLeverHost(hostname: string): boolean {
  return ["jobs.lever.co", "jobs.eu.lever.co"].includes(hostname.toLowerCase());
}

export function isTeamtailorHost(hostname: string): boolean {
  const normalized = hostname.toLowerCase();
  return normalized === "teamtailor.com" || normalized.endsWith(".teamtailor.com");
}

const LEVER_POSTING_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ASHBY_JOB_ID_PATTERN = LEVER_POSTING_ID_PATTERN;

export function isHhHost(hostname: string): boolean {
  const normalized = hostname.toLowerCase();
  return normalized === "hh.ru" || normalized.endsWith(".hh.ru");
}

export function isLinkedInUrl(url: string): boolean {
  try {
    return isLinkedInHost(new URL(url.trim()).hostname);
  } catch {
    return false;
  }
}

export function isHhUrl(url: string): boolean {
  try {
    return isHhHost(new URL(url.trim()).hostname);
  } catch {
    return false;
  }
}

export function extractLinkedInJobId(url: string): string | null {
  const directMatch = url.match(/\/jobs\/view\/(\d+)/i);
  if (directMatch?.[1]) {
    return directMatch[1];
  }

  try {
    const parsed = new URL(url);

    const currentJobId = parsed.searchParams.get("currentJobId");
    if (currentJobId && /^\d+$/.test(currentJobId)) {
      return currentJobId;
    }

    const slugMatch = parsed.pathname.match(/\/jobs\/view\/[^/?#]*?-(\d{7,})(?:[/?#]|$)/i);
    if (slugMatch?.[1]) {
      return slugMatch[1];
    }

    const sessionRedirect = parsed.searchParams.get("session_redirect");
    if (sessionRedirect) {
      const decoded = decodeURIComponent(sessionRedirect);

      const nestedMatch = decoded.match(/\/jobs\/view\/(\d+)/i);
      if (nestedMatch?.[1]) {
        return nestedMatch[1];
      }

      const nestedCurrentJobId = decoded.match(/[?&]currentJobId=(\d+)/i);
      if (nestedCurrentJobId?.[1]) {
        return nestedCurrentJobId[1];
      }

      const nestedSlugMatch = decoded.match(/\/jobs\/view\/[^\s?#]*?-(\d{7,})(?:[/?#]|$)/i);
      if (nestedSlugMatch?.[1]) {
        return nestedSlugMatch[1];
      }
    }
  } catch {
    return null;
  }

  return null;
}

export function isLeverUrl(url: string): boolean {
  try {
    return isLeverHost(new URL(url.trim()).hostname);
  } catch {
    return false;
  }
}

function isAshbyHost(hostname: string): boolean {
  const normalized = hostname.toLowerCase();
  return normalized === "jobs.ashbyhq.com" || normalized === "ashbyhq.com" || normalized.endsWith(".ashbyhq.com");
}

export function isAshbyUrl(url: string): boolean {
  return parseAshbyJobTarget(url) !== null;
}

export function parseAshbyJobTarget(url: string): AshbyJobTarget | null {
  try {
    const parsed = new URL(url);
    if (!isAshbyHost(parsed.hostname)) {
      return null;
    }

    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length < 2) {
      return null;
    }

    const boardToken = parts[0]?.trim();
    const jobId = parts[1]?.trim();
    if (!boardToken || !jobId || boardToken.toLowerCase() === "api") {
      return null;
    }

    if (!ASHBY_JOB_ID_PATTERN.test(jobId)) {
      return null;
    }

    return { boardToken, jobId };
  } catch {
    return null;
  }
}

/** Posting pages look like jobs.smartrecruiters.com/{company}/{postingId}-{slug}. */
export function parseSmartRecruitersJobTarget(url: string): SmartRecruitersJobTarget | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.toLowerCase() !== "jobs.smartrecruiters.com") {
      return null;
    }

    const [company, posting] = parsed.pathname.split("/").filter(Boolean);
    const postingId = posting?.match(/^(\d+)(?:-|$)/)?.[1];
    if (!company || !postingId || company.toLowerCase() === "oneclick-ui") {
      return null;
    }

    return { company, postingId };
  } catch {
    return null;
  }
}

export type HimalayasJobTarget = {
  companySlug: string;
  jobSlug: string;
};

function isHimalayasHost(hostname: string): boolean {
  const normalized = hostname.toLowerCase();
  return normalized === "himalayas.app" || normalized === "www.himalayas.app";
}

export function parseHimalayasJobTarget(url: string): HimalayasJobTarget | null {
  try {
    const parsed = new URL(url.trim());
    if (!isHimalayasHost(parsed.hostname)) {
      return null;
    }

    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length < 4 || parts[0]?.toLowerCase() !== "companies" || parts[2]?.toLowerCase() !== "jobs") {
      return null;
    }

    const companySlug = decodeURIComponent(parts[1] ?? "").trim();
    const jobSlug = decodeURIComponent(parts[3] ?? "").trim();
    if (!companySlug || !jobSlug) {
      return null;
    }

    return { companySlug, jobSlug };
  } catch {
    return null;
  }
}

export function isTeamtailorUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    if (!isTeamtailorHost(parsed.hostname)) {
      return false;
    }

    return /\/jobs\/\d+/i.test(parsed.pathname);
  } catch {
    return false;
  }
}

export function parseLeverJobTarget(url: string): LeverJobTarget | null {
  try {
    const parsed = new URL(url);
    if (!isLeverHost(parsed.hostname)) {
      return null;
    }

    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length < 2) {
      return null;
    }

    const site = parts[0]?.trim();
    let postingId = parts[1]?.trim();
    if (!site || !postingId) {
      return null;
    }

    if (parts[2]?.toLowerCase() === "apply") {
      postingId = parts[1]?.trim() ?? "";
    }

    if (!LEVER_POSTING_ID_PATTERN.test(postingId)) {
      return null;
    }

    const apiBase = parsed.hostname.toLowerCase() === "jobs.eu.lever.co"
      ? "https://api.eu.lever.co"
      : "https://api.lever.co";

    return { site, postingId, apiBase };
  } catch {
    return null;
  }
}

const GREENHOUSE_JOB_ID_PATTERN = /^\d+$/;
const NON_BOARD_HOST_LABELS = new Set(["www", "careers", "career", "jobs", "job", "join", "work", "apply", "hiring"]);

export function normalizeHostname(hostname: string): string {
  return hostname.toLowerCase().replace(/^www\./, "");
}

// Companies usually name their Greenhouse board after their domain (toloka.ai → "toloka").
function boardTokensFromHost(hostname: string): string[] {
  const labels = normalizeHostname(hostname).split(".").filter(Boolean);
  const names = labels.slice(0, -1).filter((label) => !NON_BOARD_HOST_LABELS.has(label));
  const tokens = names.reverse().flatMap((name) => [name, name.replace(/-/g, "")]);
  return [...new Set(tokens)].filter((token) => /^[a-z0-9_-]+$/.test(token));
}

export function parseGreenhouseJobTarget(url: string): GreenhouseJobTarget | null {
  try {
    const parsed = new URL(url);
    if (!isGreenhouseHost(parsed.hostname)) {
      // Career sites that embed a Greenhouse board link jobs with ?gh_jid=<job id>.
      const jobId = parsed.searchParams.get("gh_jid")?.trim();
      if (!jobId || !GREENHOUSE_JOB_ID_PATTERN.test(jobId)) {
        return null;
      }
      const boardTokens = boardTokensFromHost(parsed.hostname);
      return boardTokens.length ? { boardTokens, jobId, careerSiteHost: normalizeHostname(parsed.hostname) } : null;
    }

    const parts = parsed.pathname.split("/").filter(Boolean);
    const jobsIndex = parts.findIndex((part) => part.toLowerCase() === "jobs");
    if (jobsIndex > 0 && parts[jobsIndex + 1]) {
      return {
        boardTokens: [parts[jobsIndex - 1]],
        jobId: parts[jobsIndex + 1],
      };
    }

    if (parts[0]?.toLowerCase() === "embed" && parts[1]?.toLowerCase() === "job_app") {
      const boardToken = parsed.searchParams.get("for")?.trim();
      const jobId = parsed.searchParams.get("token")?.trim();
      if (boardToken && jobId) {
        return { boardTokens: [boardToken], jobId };
      }
    }
  } catch {
    return null;
  }

  return null;
}

const TELEGRAM_HOSTS = new Set(["t.me", "telegram.me", "telegram.dog"]);
const TELEGRAM_RESERVED_PATHS = new Set([
  "addstickers",
  "boost",
  "c",
  "iv",
  "joinchat",
  "login",
  "proxy",
  "share",
  "socks",
]);

export type TelegramMessageTarget = {
  username: string;
  messageId: string;
};

export function parseTelegramMessageTarget(url: string): TelegramMessageTarget | null {
  try {
    const parsed = new URL(url.trim());
    const hostname = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (!TELEGRAM_HOSTS.has(hostname)) {
      return null;
    }

    let parts = parsed.pathname.split("/").filter(Boolean);
    if (parts[0]?.toLowerCase() === "s") {
      parts = parts.slice(1);
    }

    const username = parts[0]?.trim() ?? "";
    if (!/^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(username) || TELEGRAM_RESERVED_PATHS.has(username.toLowerCase())) {
      return null;
    }

    const commentId = parsed.searchParams.get("comment")?.trim() ?? "";
    const messageId = /^\d+$/.test(commentId)
      ? commentId
      : [...parts.slice(1)].reverse().find((part) => /^\d+$/.test(part));
    if (!messageId) {
      return null;
    }

    return { username, messageId };
  } catch {
    return null;
  }
}

export function telegramEmbedUrl(target: TelegramMessageTarget): string {
  return `https://t.me/${target.username}/${target.messageId}?embed=1`;
}

/** The kinds of LinkedIn post ids, as written in `urn:li:<kind>:<id>`. */
const LINKEDIN_POST_KINDS: Record<string, LinkedInPostTarget["kind"]> = {
  activity: "activity",
  share: "share",
  ugcpost: "ugcPost",
};

export type LinkedInPostTarget = {
  kind: "activity" | "share" | "ugcPost";
  id: string;
};

function postTargetFromPath(path: string): LinkedInPostTarget | null {
  let decoded = path;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    // Keep the raw path; the URN may still be readable.
  }

  const urn = decoded.match(/\/feed\/update\/urn:li:(activity|share|ugcPost):(\d+)(?:[/?#]|$)/i);
  // Public post pages end with `<kind>-<id>-<short hash>`, e.g. `…-hiring-share-7532031614256836609-R-YJ`.
  const slug = urn ? null : decoded.match(/\/posts\/[^/?#]*?[-_](activity|share|ugcPost)-(\d{10,})(?:-[^/?#]*)?\/?(?:[?#]|$)/i);
  const match = urn ?? slug;
  const kind = match ? LINKEDIN_POST_KINDS[match[1].toLowerCase()] : undefined;
  return kind && match ? { kind, id: match[2] } : null;
}

/**
 * Reads the post a LinkedIn post URL points at: `/posts/<slug>`, `/feed/update/urn:li:…`,
 * the embed form, or a sign-in redirect that carries one of them. Query parameters such as
 * `highlightedUpdateUrn` name a reshare or comment, not the post, so they are ignored.
 */
export function parseLinkedInPostTarget(url: string): LinkedInPostTarget | null {
  try {
    const parsed = new URL(url.trim());
    if (!isLinkedInHost(parsed.hostname) || extractLinkedInJobId(url)) {
      return null;
    }

    const direct = postTargetFromPath(parsed.pathname);
    if (direct) {
      return direct;
    }

    const redirect = parsed.searchParams.get("session_redirect");
    if (!redirect) {
      return null;
    }
    const nested = new URL(redirect, "https://www.linkedin.com");
    return isLinkedInHost(nested.hostname) ? postTargetFromPath(nested.pathname) : null;
  } catch {
    return null;
  }
}

/** The canonical, publicly readable URL of a LinkedIn post. */
export function linkedInPostUrl(target: LinkedInPostTarget): string {
  return `https://www.linkedin.com/feed/update/urn:li:${target.kind}:${target.id}`;
}

export function detectSpecificSource(url: string): Exclude<JobParseSource, "jina" | "direct"> | null {
  if (parseLinkedInPostTarget(url)) {
    return "linkedin_post";
  }

  if (isLinkedInUrl(url)) {
    return "linkedin";
  }

  if (isHhUrl(url)) {
    return "hh";
  }

  if (parseGreenhouseJobTarget(url)) {
    return "greenhouse";
  }

  if (parseLeverJobTarget(url)) {
    return "lever";
  }

  if (isTeamtailorUrl(url)) {
    return "teamtailor";
  }

  if (parseAshbyJobTarget(url)) {
    return "ashby";
  }

  if (parseSmartRecruitersJobTarget(url)) {
    return "smartrecruiters";
  }

  if (parseHimalayasJobTarget(url)) {
    return "himalayas";
  }

  if (parseTelegramMessageTarget(url)) {
    return "telegram";
  }

  return null;
}

export function normalizeJobUrl(rawUrl: string): string {
  if (typeof rawUrl !== "string") {
    throw new JobParserError("INVALID_URL", "Job URL must be a string.");
  }

  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new JobParserError("INVALID_URL", "Job URL is required.");
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new JobParserError("INVALID_URL", "Please paste a valid job URL.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new JobParserError("INVALID_URL", "Please paste an http(s) job URL.");
  }

  if (isLinkedInHost(parsed.hostname)) {
    const jobId = extractLinkedInJobId(trimmed);
    if (jobId) {
      return `https://www.linkedin.com/jobs/view/${jobId}`;
    }
    const post = parseLinkedInPostTarget(trimmed);
    if (post) {
      return linkedInPostUrl(post);
    }
    throw new JobParserError(
      "LINKEDIN_JOB_ID_NOT_FOUND",
      "Please paste a LinkedIn job URL (https://www.linkedin.com/jobs/view/<jobId>) or a LinkedIn post URL.",
    );
  }

  parsed.hash = "";
  return parsed.toString();
}

export const JOB_PARSE_SOURCES = [
  "linkedin",
  "greenhouse",
  "hh",
  "lever",
  "teamtailor",
  "ashby",
  "smartrecruiters",
  "himalayas",
  "telegram",
  "linkedin_post",
  "jina",
  "direct",
] as const;

export type JobParseSource = (typeof JOB_PARSE_SOURCES)[number];

export function isJobParseSource(value: unknown): value is JobParseSource {
  return typeof value === "string" && (JOB_PARSE_SOURCES as readonly string[]).includes(value);
}

/** A question from the vacancy's own application form, as exposed by the ATS. */
export type ApplicationQuestion = {
  label: string;
  required: boolean;
  /** Choice labels for select questions; empty for free-text, yes/no and file fields. */
  options: string[];
};

/** Workplace type as the ATS records it in a structured field. */
export type JobWorkMode = "remote" | "hybrid" | "onsite";

export type ParsedJobFields = {
  companyName: string;
  positionTitle: string;
  salary: string;
  location: string;
  jobDescription: string;
  /**
   * Present only for sources with a structured workplace-type field (Ashby, Lever,
   * SmartRecruiters). The posting page often shows it outside the description, so the description
   * alone may not state it.
   */
  workMode?: JobWorkMode;
  /** Present only for sources that expose the application form (Ashby, Greenhouse). */
  applicationQuestions?: ApplicationQuestion[];
  /**
   * The page's own statement that this posting no longer accepts applications, quoted
   * verbatim from the fetched text. Present only when the page says so; many closed postings
   * still return HTTP 200 with the full description.
   */
  closedNotice?: string;
  warnings: string[];
};

export type JobParseResult = ParsedJobFields & {
  ok: boolean;
  url: string;
  source: JobParseSource;
  errorCode?: string;
  errorMessage?: string;
};

export type OpenRouterRequestConfig = {
  model?: string;
  temperature?: number;
  top_p?: number;
  top_k?: number;
  max_tokens?: number;
  reasoning?: unknown;
  chat_template_kwargs?: unknown;
  [key: string]: unknown;
};

export type JobParserConfig = {
  openRouterApiKey: string;
  llmModel?: string;
  openRouter?: OpenRouterRequestConfig;
};

export type JobParseOptions = {
  signal?: AbortSignal;
};

export class JobParserError extends Error {
  readonly code: string;

  constructor(code: string, message: string, readonly httpStatus?: number) {
    super(message);
    this.name = "JobParserError";
    this.code = code;
  }
}

import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { initializeJobParser, isJobParseSource, JOB_PARSE_SOURCES, parseJob } from "../src/index.js";
import { resetJobParserForTests } from "../src/parse.js";
import {
  detectSpecificSource,
  isAshbyUrl,
  isHhUrl,
  isLeverUrl,
  isTeamtailorUrl,
  parseHimalayasJobTarget,
  parseSmartRecruitersJobTarget,
  normalizeJobUrl,
  parseLinkedInPostTarget,
  parseTelegramMessageTarget,
} from "../src/utils/url.js";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const LINKEDIN_URL = "https://www.linkedin.com/jobs/view/4402429247/";
const RUBY_LINKEDIN_URL = "https://www.linkedin.com/jobs/view/4411409358";
const GREENHOUSE_URL = "https://job-boards.eu.greenhouse.io/brainrocketltd/jobs/4643018101";
const LEVER_URL = "https://jobs.lever.co/binance/8a4660a3-28de-41e6-bcaf-ef404c481338";
const HH_URL = "https://nn.hh.ru/vacancy/133066281";
const TEAMTAILOR_URL = "https://interventure.teamtailor.com/jobs/7674883-senior-ai-native-fullstack-engineer-ringier-team";
const HIMALAYAS_URL = "https://himalayas.app/companies/elvoro/jobs/ai-app-developer-chatgpt-claude-grok-connectors-elvoro-ltd";
const HIMALAYAS_SEARCH_URL = "https://himalayas.app/jobs/api/search";
const HIMALAYAS_JOB = JSON.parse(
  readFileSync(new URL("./fixtures/himalayas-elvoro.json", import.meta.url), "utf8"),
) as Record<string, unknown>;
const ASHBY_URL = "https://jobs.ashbyhq.com/improbable/f5e52200-8498-4f73-bbcb-5452a34dfa82";
const SMARTRECRUITERS_URL = "https://jobs.smartrecruiters.com/NielsenIQ/744000157527725-full-stack-software-engineer";
const SMARTRECRUITERS_API_URL = "https://api.smartrecruiters.com/v1/companies/NielsenIQ/postings/744000157527725";

function smartRecruitersPosting(flags: Record<string, unknown>) {
  return {
    id: "744000157527725",
    name: "Full Stack Software Engineer",
    company: { identifier: "NielsenIQ", name: "NielsenIQ" },
    location: { city: "Madrid", region: "M", country: "es", fullLocation: "Madrid, M, Spain", ...flags },
    compensation: { min: 55000, max: 60000, currency: "EUR", period: "YEARLY" },
    jobAd: {
      sections: {
        companyDescription: {
          title: "Company Description",
          text: "<p>NIQ Cadence helps brands decide how to spend their marketing budget across channels and markets.</p>",
        },
        jobDescription: {
          title: "Job Description",
          text: "<ul><li>Deliver each feature end to end, from the design to Angular screens and FastAPI endpoints.</li></ul>",
        },
        qualifications: {
          title: "Qualifications",
          text: "<ul><li>5 or more years of professional software development with TypeScript and Python.</li></ul>",
        },
      },
    },
  };
}

const LONG_DESCRIPTION = [
  "About the job",
  "Example Labs builds reliable software for customer-facing workflows across enterprise teams.",
  "As a Frontend Engineer, you will build product surfaces with React, TypeScript, and strong UI craft.",
  "You will collaborate with product, design, and backend engineers to ship accessible customer features.",
  "Requirements include production TypeScript experience, strong testing habits, and clear communication.",
].join("\n");

const SECTIONED_DESCRIPTION = [
  "Senior Frontend Engineer",
  "Example Labs",
  "About the role",
  "Example Labs builds reliable product surfaces for enterprise workflow teams.",
  "This role focuses on customer-facing dashboards, collaboration features, and accessible workflow tools.",
  "Key Responsibilities",
  "- Build accessible React and TypeScript interfaces for customer-facing dashboards.",
  "- Partner with product, design, and backend engineers to ship reliable product workflows.",
  "- Improve test coverage, frontend architecture, and performance for high-traffic features.",
  "Required experience",
  "- 5+ years building production web applications with React and TypeScript.",
  "- Strong testing habits, product judgment, and written communication.",
  "Benefits",
  "- Remote-first team with health coverage, learning budget, and flexible working hours.",
].join("\n");

const HH_DOM_FIXTURE = `
  <html>
    <body>
      <header>Навигация hh.ru</header>
      <main>
        <h1 data-qa="vacancy-title">Senior Fullstack Developer (Node.js + React)</h1>
        <a data-qa="vacancy-company-name">ООО&nbsp;Кидс Аппс</a>
        <span data-qa="vacancy-salary">от 300 000 ₽ на руки</span>
        <p data-qa="vacancy-view-location">Нижний Новгород</p>
        <div data-qa="vacancy-description">
          <p><strong>LogicLike — цифровая платформа для развития логики и мышления</strong> у детей и взрослых.</p>
          <p>Мы создаем образовательные продукты, которые помогают миллионам пользователей учиться через практику.</p>
          <p>Сейчас мы ищем Senior Fullstack Developer, который будет развивать продуктовую платформу на Node.js и React.</p>
          <ul>
            <li>Проектировать и развивать backend-сервисы на Node.js.</li>
            <li>Разрабатывать пользовательские интерфейсы на React и TypeScript.</li>
            <li>Участвовать в архитектурных решениях, ревью кода и улучшении инженерных процессов.</li>
          </ul>
          <p>Нам важно, чтобы кандидат умел самостоятельно доводить задачи до результата и бережно относился к качеству продукта.</p>
        </div>
        <aside>
          <div data-qa="vacancy-serp__vacancy_snippet_responsibility">
            Разрабатывать архитектуру и инфраструктуру для игровых проектов.
          </div>
          <div data-qa="vacancy-serp__vacancy_snippet_requirement">
            Опыт с Unity и игровыми backend-сервисами.
          </div>
        </aside>
      </main>
    </body>
  </html>
`;

const TEAMTAILOR_DOM_FIXTURE = `
  <html>
    <head>
      <title>Senior AI-Native Fullstack Engineer - Ringier Team - InterVenture</title>
      <meta property="og:title" content="Senior AI-Native Fullstack Engineer - Ringier Team - InterVenture" />
      <script type="application/ld+json">
        {
          "@context": "http://schema.org/",
          "@type": "JobPosting",
          "title": "Senior AI-Native Fullstack Engineer - Ringier Team",
          "description": "&lt;p&gt;Ringier is a leading international media and technology company based in Switzerland, with a strong presence in digital marketplaces, media, and data-driven solutions.&lt;/p&gt;&lt;p&gt;We are looking for a Senior Fullstack Engineer who has moved past the era of manual boilerplate.&lt;/p&gt;&lt;p&gt;&lt;strong&gt;Your responsibilities:&lt;/strong&gt;&lt;/p&gt;&lt;ul&gt;&lt;li&gt;Lead Agentic Workflows across the full TypeScript and Node.js stack.&lt;/li&gt;&lt;li&gt;Leverage AWS CDK and automated agents to deploy infrastructure-as-code.&lt;/li&gt;&lt;li&gt;Maintain standards for type-safety, security, and performance.&lt;/li&gt;&lt;/ul&gt;&lt;p&gt;Your Tech Stack knowledge: TypeScript, Node.js and AWS.&lt;/p&gt;",
          "identifier": {
            "@type": "PropertyValue",
            "name": "InterVenture",
            "value": "7674883"
          },
          "employmentType": "FULL_TIME",
          "hiringOrganization": {
            "@type": "Organization",
            "name": "InterVenture",
            "sameAs": "https://interventure.teamtailor.com"
          },
          "jobLocation": [
            {
              "@type": "Place",
              "address": {
                "@type": "PostalAddress",
                "addressLocality": "Beograd",
                "addressCountry": "RS"
              }
            },
            {
              "@type": "Place",
              "address": {
                "@type": "PostalAddress",
                "addressLocality": "Niš",
                "addressCountry": "RS"
              }
            },
            {
              "@type": "Place",
              "address": {
                "@type": "PostalAddress",
                "addressLocality": "Novi Sad",
                "addressCountry": "RS"
              }
            }
          ]
        }
      </script>
    </head>
    <body class="jobs show">
      <main data-careersite--jobs--form-overlay-job-id-value="7674883">
        <h1 class="font-company-header">Senior AI-Native Fullstack Engineer - Ringier Team</h1>
        <section class="pt-20 pb-12">
          <div class="prose font-company-body" data-controller="careersite--responsive-video">
            <p>Ringier is a leading international media and technology company based in Switzerland.</p>
          </div>
        </section>
        <dl>
          <dt>Department</dt>
          <dd>Node</dd>
          <dt>Locations</dt>
          <dd>
            <a href="https://interventure.teamtailor.com/locations/belgrade">Belgrade</a>,
            <a href="https://interventure.teamtailor.com/locations/nis">Niš</a>,
            <a href="https://interventure.teamtailor.com/locations/novi-sad">Novi Sad</a>
          </dd>
        </dl>
      </main>
    </body>
  </html>
`;

const WORK_AM_URL = "https://work.am/en/job/289/190/viva-armenia-frontend-developer";

// Compact shape of the vacancy inspected at WORK_AM_URL on 2026-09-18: the Jina body
// carries the description without the employer, while the page HTML carries the
// company name and the document title.
const WORK_AM_RESPONSIBILITIES = [
  "Review existing React/frontend source code and architecture.",
  "Receive repositories and establish local development environment.",
  "Understand frontend modules, components and routing.",
  "Review API integrations and authentication/authorization flows.",
  "Review state-management approach and application configuration.",
  "Review dependencies, package management and build tooling.",
  "Understand CI/CD and frontend deployment process.",
  "Identify technical debt, obsolete dependencies and known defects.",
  "Maintain and enhance existing React-based functionality.",
  "Develop new interfaces and reusable frontend components.",
  "Participate in frontend architecture modernization.",
  "Implement the approved My Viva design system.",
  "Integrate frontend functionality with backend APIs.",
  "Improve performance, maintainability and code quality.",
  "Implement responsive and accessible interfaces.",
  "Perform peer code reviews.",
  "Troubleshoot frontend production issues.",
  "Perform root-cause analysis and defect resolution.",
  "Support production deployments and hotfixes.",
  "Address browser/device compatibility issues.",
  "Monitor and improve frontend performance.",
];

const WORK_AM_DELIVERABLES = [
  "Independently buildable/deployable React solution.",
  "Frontend architecture/dependency documentation.",
  "Reusable component library.",
  "Implementation of approved UI/UX designs.",
  "Technical-debt register.",
  "Production defect resolution.",
  "Ongoing frontend enhancements.",
];

const WORK_AM_HEADLINE =
  "JOB DESCRIPTION: The Frontend Developer-React will take ownership of applicable existing My Viva web/frontend components and develop, modernize and support React-based customer and internal interfaces.";
const WORK_AM_FINAL_RESPONSIBILITY = `- ${WORK_AM_RESPONSIBILITIES.at(-1)}`;
const WORK_AM_FINAL_DELIVERABLE = `- ${WORK_AM_DELIVERABLES.at(-1)}`;

const WORK_AM_DESCRIPTION = [
  WORK_AM_HEADLINE,
  "JOB RESPONSIBILITIES:",
  ...WORK_AM_RESPONSIBILITIES.map((line) => `- ${line}`),
  "Key Deliverables",
  ...WORK_AM_DELIVERABLES.map((line) => `- ${line}`),
].join("\n");

const WORK_AM_JINA_TEXT = [
  "Title: Frontend Developer",
  `URL Source: ${WORK_AM_URL}`,
  "Markdown Content:",
  WORK_AM_DESCRIPTION,
].join("\n");

const WORK_AM_HTML_FIXTURE = `
  <html>
    <head>
      <title>Frontend Developer</title>
      <meta property="og:title" content="Frontend Developer" />
      <meta property="og:site_name" content="work.am" />
    </head>
    <body>
      <header>Jobs Companies Pricing</header>
      <main>
        <a class="company-name" href="/en/company/289">Viva Armenia</a>
        <span class="active-till">Active till 22 Sep, 2026</span>
        <div class="job-description">
          <p>${WORK_AM_HEADLINE}</p>
          <p>JOB RESPONSIBILITIES:</p>
          <ul>${WORK_AM_RESPONSIBILITIES.map((line) => `<li>${line}</li>`).join("")}</ul>
          <h3>Key Deliverables</h3>
          <ul>${WORK_AM_DELIVERABLES.map((line) => `<li>${line}</li>`).join("")}</ul>
        </div>
      </main>
    </body>
  </html>
`;
function okResponse(body: string, contentType = "text/html; charset=utf-8"): Response {
  return new Response(body, {
    status: 200,
    headers: { "Content-Type": contentType },
  });
}

function okJson(body: unknown): Response {
  return okResponse(JSON.stringify(body), "application/json; charset=utf-8");
}

function openRouterResponse(body: unknown): Response {
  return okJson({
    choices: [
      {
        message: {
          content: JSON.stringify(body),
        },
      },
    ],
  });
}

describe("parseJob", () => {
  afterEach(() => {
    resetJobParserForTests();
    vi.unstubAllGlobals();
  });

  it("exports JOB_PARSE_SOURCES and isJobParseSource for consumers", () => {
    expect(JOB_PARSE_SOURCES).toEqual([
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
    ]);
    expect(isJobParseSource("lever")).toBe(true);
    expect(isJobParseSource("teamtailor")).toBe(true);
    expect(isJobParseSource("ashby")).toBe(true);
    expect(isJobParseSource("smartrecruiters")).toBe(true);
    expect(isJobParseSource("himalayas")).toBe(true);
    expect(isJobParseSource("telegram")).toBe(true);
    expect(isJobParseSource("linkedin_post")).toBe(true);
    expect(isJobParseSource("manual")).toBe(false);
    expect(isJobParseSource(null)).toBe(false);
  });

  it("extracts LinkedIn guest title, company, and description without OpenRouter", async () => {
    const linkedinGuestHtml = `
      <html>
        <body>
          <h2 class="top-card-layout__title topcard__title">Frontend Developer</h2>
          <a class="topcard__org-name-link">Synthesia</a>
          <span class="topcard__flavor topcard__flavor--bullet">London, England, United Kingdom</span>
          <div class="compensation__salary">Base pay range $120,000/yr - $150,000/yr</div>
          <section class="core-section-container my-3 description">
            <div class="description__text description__text--rich">
              <section class="show-more-less-html">
                <div class="show-more-less-html__markup">
                  <h3>About the job</h3>
                  <p>Synthesia is the world's leading AI video platform for business, used by global enterprises.</p>
                  <p>As a Frontend Developer, you will build product surfaces with React, TypeScript, and strong UI craft.</p>
                  <p>You will collaborate with product, design, and backend engineers to ship accessible customer features.</p>
                </div>
              </section>
            </div>
          </section>
        </body>
      </html>
    `;
    const fetchMock = vi.fn(async (input: unknown) => {
      if (String(input) === "https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/4402429247") {
        return okResponse(linkedinGuestHtml);
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(LINKEDIN_URL);

    expect(result.ok).toBe(true);
    expect(result.url).toBe("https://www.linkedin.com/jobs/view/4402429247");
    expect(result.source).toBe("linkedin");
    expect(result.companyName).toBe("Synthesia");
    expect(result.positionTitle).toBe("Frontend Developer");
    expect(result.location).toBe("London, England, United Kingdom");
    expect(result.salary).toBe("Base pay range $120,000/yr - $150,000/yr");
    expect(result.jobDescription).toContain("About the job");
    expect(result.jobDescription).not.toContain("top-card-layout");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retries the LinkedIn guest endpoint after a rate limit instead of falling back", async () => {
    const linkedinGuestHtml = `
      <html>
        <body>
          <h2 class="top-card-layout__title topcard__title">Frontend Developer</h2>
          <a class="topcard__org-name-link">Synthesia</a>
          <div class="show-more-less-html__markup">${LONG_DESCRIPTION.split("\n").map((line) => `<p>${line}</p>`).join("")}</div>
        </body>
      </html>
    `;
    let guestCalls = 0;
    const fetchMock = vi.fn(async (input: unknown) => {
      if (String(input) === "https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/4402429247") {
        guestCalls += 1;
        return guestCalls < 3 ? new Response("", { status: 429 }) : okResponse(linkedinGuestHtml);
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(LINKEDIN_URL);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("linkedin");
    expect(result.companyName).toBe("Synthesia");
    expect(result.positionTitle).toBe("Frontend Developer");
    expect(result.warnings).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("stops retrying LinkedIn after a bounded number of rate limits", async () => {
    let guestCalls = 0;
    const fetchMock = vi.fn(async (input: unknown) => {
      if (String(input).startsWith("https://www.linkedin.com/jobs-guest/")) {
        guestCalls += 1;
        return new Response("", { status: 429 });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(LINKEDIN_URL);

    expect(result.ok).toBe(false);
    expect(guestCalls).toBe(4);
    expect(result.warnings).toContain("linkedin attempt failed: LinkedIn guest endpoint returned HTTP 429 after 4 attempt(s).");
  });

  it("does not truncate LinkedIn descriptions when prose mentions languages", async () => {
    const linkedinGuestHtml = `
      <html>
        <body>
          <h1 class="top-card-layout__title topcard__title">Senior Full Stack Engineer - EMEA</h1>
          <a class="topcard__org-name-link">Deel</a>
          <section class="core-section-container my-3 description">
            <div class="description__text description__text--rich">
              <section class="show-more-less-html" data-max-lines="5">
                <div class="show-more-less-html__markup show-more-less-html__markup--clamp-after-5 relative overflow-hidden">
                  <strong>Who We Are Is What We Do.<br><br></strong>
                  Deel is the all-in-one payroll and HR platform for global teams. Our vision is to unlock global opportunity for every person, team, and business. Built for the way the world works today, Deel combines HRIS, payroll, compliance, benefits, performance, and equipment management into one seamless platform.<br><br>
                  Among the largest globally distributed companies in the world, our team of 7,000 spans more than 100 countries, speaks 74 languages, and brings a connected and dynamic culture that drives continuous learning and innovation for our customers.<br><br>
                  <strong>Summary<br><br></strong>
                  The Senior Full Stack Engineer is responsible for designing, developing, and maintaining both the front-end and back-end components of Deel's platform.<br><br>
                  <strong>Responsibilities<br><br></strong>
                  <ul>
                    <li>You will develop high-quality, responsive web applications using TypeScript, Javascript, React, and Express.</li>
                    <li>You will create and optimize database schemas, queries, and interactions with Postgres.</li>
                  </ul>
                </div>
              </section>
            </div>
          </section>
        </body>
      </html>
    `;
    const fetchMock = vi.fn(async (input: unknown) => {
      if (String(input) === "https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/4402429247") {
        return okResponse(linkedinGuestHtml);
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(LINKEDIN_URL);

    expect(result.ok).toBe(true);
    expect(result.jobDescription).toContain("speaks 74 languages");
    expect(result.jobDescription).toContain("Summary");
    expect(result.jobDescription).toContain("You will develop high-quality");
  });

  it("keeps full LinkedIn descriptions when prose mentions industries and language", async () => {
    const linkedinGuestHtml = `
      <html>
        <body>
          <h1 class="top-card-layout__title topcard__title">Senior Full-Stack Developer (Next.js)</h1>
          <a class="topcard__org-name-link">Ruby Labs</a>
          <section class="core-section-container my-3 description">
            <div class="description__text description__text--rich">
              <section class="show-more-less-html" data-max-lines="5">
                <div class="show-more-less-html__markup show-more-less-html__markup--clamp-after-5 relative overflow-hidden">
                  <strong>About Us<br><br></strong>
                  Ruby Labs is a leading tech company that creates and operates innovative consumer products. We offer a diverse range of opportunities across the health, education, and entertainment industries. Our innovative teams are driving the future of consumer-led products, and we're always looking for passionate individuals to join us.<br><br>
                  <strong>About The Role<br><br></strong>
                  We’re building and scaling a profitable D2C platform used by hundreds of thousands of customers globally, processing large volumes of traffic and revenue every month. The product is well beyond MVP: it’s battle-tested in production, monetizing at scale, and now entering a phase of rapid growth and expansion.<br><br>
                  We're looking for a <strong>Senior Next.js Full-Stack Engineer </strong>who brings both technical depth and a sense of ownership. You won't just be shipping code, you'll be shaping architecture, improving reliability, and raising the engineering bar across a system that real users depend on every day.<br><br>
                  <strong><strong>Key Responsibilities<br><br></strong></strong>
                  <ul>
                    <li>Take ownership of core product components from concept to deployment.</li>
                    <li>Collaborate with the Product team to design scalable and maintainable architectures.</li>
                    <li>Participate in and lead code reviews and ensure best practices across the team.</li>
                    <li>Maintain high code quality and application performance in a fast-paced, high-traffic environment.</li>
                  </ul>
                  <strong>Qualifications<br><br></strong>
                  Core Technical Skills<br><br>
                  <ul>
                    <li>At least 4 years of experience with Next.js for full-stack application development.</li>
                    <li>Strong expertise in JavaScript/TypeScript and modern ReactJS.</li>
                    <li>Experience with CI/CD pipelines, Docker, and cloud infrastructure.</li>
                  </ul>
                  Leadership &amp; Collaboration<br><br>
                  <ul>
                    <li>Demonstrated ability to mentor other engineers and elevate team performance.</li>
                    <li>Fluency in Russian and/or Ukrainian language.</li>
                  </ul>
                  <strong><strong>Nice to have<br><br></strong></strong>
                  <ul>
                    <li>Experience in D2C SaaS products.</li>
                    <li>Experience working in a fast-paced, high-growth startup environment.</li>
                  </ul>
                </div>
              </section>
            </div>
          </section>
        </body>
      </html>
    `;
    const fetchMock = vi.fn(async (input: unknown) => {
      if (String(input) === "https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/4411409358") {
        return okResponse(linkedinGuestHtml);
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(RUBY_LINKEDIN_URL);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("linkedin");
    expect(result.companyName).toBe("Ruby Labs");
    expect(result.positionTitle).toBe("Senior Full-Stack Developer (Next.js)");
    expect(result.jobDescription.length).toBeGreaterThan(1_000);
    expect(result.jobDescription).toContain("About The Role");
    expect(result.jobDescription).toContain("Key Responsibilities");
    expect(result.jobDescription).toContain("Qualifications");
    expect(result.jobDescription).toContain("Nice to have");
    expect(result.jobDescription).toContain("Fluency in Russian and/or Ukrainian language");
    expect(result.warnings).not.toContain("Job description is short; result may be incomplete.");
  });

  it("uses the Greenhouse board API before generic fallbacks", async () => {
    const greenhousePayload = {
      title: "Senior Node.js Developer",
      company_name: "BrainRocket",
      location: { name: "Limassol, Cyprus" },
      metadata: [
        { name: "Salary range", value: "€70,000 - €90,000" },
      ],
      questions: [
        { label: "First Name", required: true, fields: [{ name: "first_name", type: "input_text", values: [] }] },
        { label: "Are you willing to work four days per week in our Limassol office?", required: true, fields: [{ name: "question_1", type: "input_text", values: [] }] },
        {
          label: "Will you require visa sponsorship?",
          required: false,
          fields: [{ name: "question_2", type: "multi_value_single_select", values: [{ label: "Yes", value: 1 }, { label: "No", value: 0 }] }],
        },
        { label: "   ", required: true, fields: [] },
      ],
      compliance: [{ type: "eeoc", questions: [{ label: "VeteranStatus", required: false, fields: [] }] }],
      content: [
        "&lt;div&gt;&lt;p&gt;BrainRocket is a global company creating end-to-end tech products for fintech clients.&lt;/p&gt;&lt;/div&gt;",
        "&lt;div&gt;&lt;p&gt;We are looking for a skilled Senior Node.js Developer to join our product engineering team.&lt;/p&gt;",
        "&lt;p&gt;&lt;strong&gt;Requirements:&lt;/strong&gt;&lt;br&gt;Strong JavaScript and TypeScript knowledge.&lt;br&gt;",
        "3+ years of commercial experience with Node.js, Redis, MongoDB, and MySQL.&lt;/p&gt;&lt;/div&gt;",
      ].join(""),
    };
    const fetchMock = vi.fn(async (input: unknown) => {
      if (String(input) === "https://boards-api.greenhouse.io/v1/boards/brainrocketltd/jobs/4643018101?questions=true") {
        return okJson(greenhousePayload);
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(GREENHOUSE_URL);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("greenhouse");
    expect(result.companyName).toBe("BrainRocket");
    expect(result.positionTitle).toBe("Senior Node.js Developer");
    expect(result.location).toBe("Limassol, Cyprus");
    expect(result.salary).toBe("€70,000 - €90,000");
    expect(result.applicationQuestions).toEqual([
      { label: "First Name", required: true, options: [] },
      { label: "Are you willing to work four days per week in our Limassol office?", required: true, options: [] },
      { label: "Will you require visa sponsorship?", required: false, options: ["Yes", "No"] },
    ]);
    expect(result.jobDescription).toContain("BrainRocket is a global company");
    expect(result.jobDescription).toContain("Requirements:");
    expect(result.jobDescription).not.toContain("Title:");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reads a Greenhouse job embedded on a company career site", async () => {
    const careerUrl = "https://toloka.ai/careers/info?jid=4909630101&gh_jid=4909630101";
    const fetchMock = vi.fn(async (input: unknown) => {
      if (String(input) === "https://boards-api.greenhouse.io/v1/boards/toloka/jobs/4909630101?questions=true") {
        return okJson({
          title: "Freelance Forward Deployed AI Engineer",
          company_name: "Toloka",
          absolute_url: careerUrl,
          location: { name: "European Union" },
          content: "&lt;p&gt;Toloka builds training data for AI agents. We are looking for a Forward Deployed AI Engineer to ship evaluation pipelines with our clients.&lt;/p&gt;&lt;p&gt;You will design agent environments, write Python tooling, and work directly with research teams.&lt;/p&gt;",
        });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    expect(detectSpecificSource(careerUrl)).toBe("greenhouse");
    const result = await parseJob(careerUrl);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("greenhouse");
    expect(result.companyName).toBe("Toloka");
    expect(result.positionTitle).toBe("Freelance Forward Deployed AI Engineer");
    expect(result.location).toBe("European Union");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("ignores a guessed Greenhouse board whose job belongs to another site", async () => {
    const careerUrl = "https://careers.acme.com/open-roles?gh_jid=123456";
    const fetchMock = vi.fn(async (input: unknown) => {
      if (String(input).startsWith("https://boards-api.greenhouse.io/v1/boards/acme/jobs/123456")) {
        return okJson({ title: "Other", company_name: "Other", absolute_url: "https://other.example/jobs/123456", content: "x" });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(careerUrl);

    expect(result.positionTitle).not.toBe("Other");
    expect(result.warnings).toContain("greenhouse attempt failed: No Greenhouse board for careers.acme.com lists job 123456.");
  });

  it("detects lever.co job URLs as the Lever source", () => {
    expect(isLeverUrl(LEVER_URL)).toBe(true);
    expect(isLeverUrl("https://jobs.eu.lever.co/binance/8a4660a3-28de-41e6-bcaf-ef404c481338")).toBe(true);
    expect(isLeverUrl("https://jobs.lever.co/binance/8a4660a3-28de-41e6-bcaf-ef404c481338/apply")).toBe(true);
    expect(isLeverUrl("https://example.com/jobs/123")).toBe(false);
    expect(detectSpecificSource(LEVER_URL)).toBe("lever");
  });

  it("uses the Lever postings API before generic fallbacks", async () => {
    const leverPayload = {
      text: "Pioneer Talent Program - AI Agent Developer",
      workplaceType: "remote",
      categories: {
        location: "Asia",
        allLocations: ["Asia", "Hong Kong", "Taiwan, Taipei", "UAE, Dubai"],
      },
      openingPlain: [
        "Binance is a leading global blockchain ecosystem behind the world's largest cryptocurrency exchange by trading volume and registered users.",
        "We are trusted by over 230 million people in 100+ countries for our industry-leading security, user fund transparency, trading engine speed, deep liquidity, and an unmatched portfolio of digital-asset products.",
        "Binance offerings range from trading and finance to education, research, payments, institutional services, Web3 features, and more.",
      ].join(" "),
      lists: [
        {
          text: "About the Role",
          content: "<p>We are looking for an AI Agent Engineer to join our team as part of Tech Seeds 2026.</p><p>Design and build AI agent workflows and LLM-powered systems for real business use cases.</p>",
        },
        {
          text: "What We're Looking For",
          content: "<ul><li>Strong programming fundamentals in Java or Python.</li><li>Strong curiosity about LLMs, AI agents, tool use, retrieval, evaluation, and production AI systems.</li></ul>",
        },
      ],
      additionalPlain: "Competitive salary and company benefits. Work-from-home arrangement.",
    };
    const fetchMock = vi.fn(async (input: unknown) => {
      if (String(input) === "https://api.lever.co/v0/postings/binance/8a4660a3-28de-41e6-bcaf-ef404c481338?mode=json") {
        return okJson(leverPayload);
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(LEVER_URL);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("lever");
    expect(result.companyName).toBe("Binance");
    expect(result.positionTitle).toBe("Pioneer Talent Program - AI Agent Developer");
    expect(result.location).toBe("Asia / Hong Kong / Taiwan, Taipei / UAE, Dubai / Remote");
    expect(result.jobDescription).toContain("Binance is a leading global blockchain ecosystem");
    expect(result.jobDescription).toContain("About the Role");
    expect(result.jobDescription).toContain("AI Agent Engineer");
    expect(result.jobDescription).toContain("What We're Looking For");
    expect(result.jobDescription).toContain("Competitive salary and company benefits");
    expect(result.workMode).toBe("remote");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["hybrid", "hybrid"],
    ["onsite", "onsite"],
    ["unspecified", undefined],
  ])("returns the Lever workplace type %s as the work mode", async (workplaceType, workMode) => {
    const fetchMock = vi.fn(async () => okJson({
      text: "Staff Software Engineer",
      workplaceType,
      categories: { location: "Krakow", allLocations: ["Krakow"] },
      descriptionPlain: LONG_DESCRIPTION,
    }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(LEVER_URL);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("lever");
    // Only a remote workplace type is added to the location text.
    expect(result.location).toBe("Krakow");
    expect(result.workMode).toBe(workMode);
    if (!workMode) {
      expect(result).not.toHaveProperty("workMode");
    }
  });

  it("detects hh.ru and regional HH subdomains as the HH source", () => {
    expect(isHhUrl("https://hh.ru/vacancy/133066281")).toBe(true);
    expect(isHhUrl("https://nn.hh.ru/vacancy/133066281")).toBe(true);
    expect(isHhUrl("https://example.hh.ru/vacancy/133066281")).toBe(true);
    expect(isHhUrl("https://not-hh.ru/vacancy/133066281")).toBe(false);
    expect(detectSpecificSource("https://nn.hh.ru/vacancy/133066281")).toBe("hh");
  });

  it("extracts HH vacancy fields from scoped data-qa selectors without OpenRouter", async () => {
    const fetchMock = vi.fn(async (input: unknown) => {
      if (String(input) === HH_URL) {
        return okResponse(HH_DOM_FIXTURE);
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(HH_URL);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("hh");
    expect(result.positionTitle).toBe("Senior Fullstack Developer (Node.js + React)");
    expect(result.companyName).toBe("ООО Кидс Аппс");
    expect(result.salary).toBe("от 300 000 ₽ на руки");
    expect(result.location).toBe("Нижний Новгород");
    expect(result.jobDescription).toContain("LogicLike — цифровая платформа для развития логики и мышления");
    expect(result.jobDescription).toContain("- Проектировать и развивать backend-сервисы на Node.js.");
    expect(result.jobDescription).not.toContain("Разрабатывать архитектуру и инфраструктуру для игровых проектов");
    expect(result.jobDescription).not.toContain("Опыт с Unity и игровыми backend-сервисами");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("falls back from HH parsing to Jina and keeps fallback warnings", async () => {
    initializeJobParser({ openRouterApiKey: "test-openrouter-key" });
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url === HH_URL) {
        return okResponse(`
          <h1 data-qa="vacancy-title">Senior Fullstack Developer (Node.js + React)</h1>
          <a data-qa="vacancy-company-name">ООО&nbsp;Кидс Аппс</a>
          <div data-qa="vacancy-description">Short.</div>
        `);
      }
      if (url === `https://r.jina.ai/${HH_URL}`) {
        return okResponse(`
          Title: Senior Backend Engineer
          URL Source: ${HH_URL}
          Markdown Content:
          # Senior Backend Engineer
          Example Labs
          ${LONG_DESCRIPTION}
        `, "text/plain; charset=utf-8");
      }
      if (url === OPENROUTER_URL) {
        return openRouterResponse({
          companyName: "Example Labs",
          positionTitle: "Senior Backend Engineer",
          salary: "$140,000 - $180,000",
          location: "Remote, United States",
          jobDescription: LONG_DESCRIPTION,
          warnings: [],
        });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(HH_URL);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("jina");
    expect(result.companyName).toBe("Example Labs");
    expect(result.positionTitle).toBe("Senior Backend Engineer");
    expect(result.salary).toBe("$140,000 - $180,000");
    expect(result.location).toBe("Remote, United States");
    expect(result.warnings.some((warning) => warning.includes("hh attempt failed"))).toBe(true);
    expect(fetchMock.mock.calls.map(([input]) => String(input))).toEqual([
      HH_URL,
      `https://r.jina.ai/${HH_URL}`,
      OPENROUTER_URL,
    ]);
  });

  it("falls back from HH parsing through Jina to direct fetch", async () => {
    initializeJobParser({ openRouterApiKey: "test-openrouter-key" });
    let hhFetchCount = 0;
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url === HH_URL) {
        hhFetchCount += 1;
        if (hhFetchCount === 1) {
          return new Response("", { status: 500 });
        }
        return okResponse(`<main>${LONG_DESCRIPTION}</main>`);
      }
      if (url === `https://r.jina.ai/${HH_URL}`) {
        return new Response("", { status: 429 });
      }
      if (url === OPENROUTER_URL) {
        return openRouterResponse({
          companyName: "Example Labs",
          positionTitle: "Frontend Engineer",
          jobDescription: LONG_DESCRIPTION,
          warnings: [],
        });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(HH_URL);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("direct");
    expect(result.companyName).toBe("Example Labs");
    expect(result.positionTitle).toBe("Frontend Engineer");
    expect(result.warnings.some((warning) => warning.includes("hh attempt failed"))).toBe(true);
    expect(result.warnings.some((warning) => warning.includes("jina attempt failed"))).toBe(true);
    expect(fetchMock.mock.calls.map(([input]) => String(input))).toEqual([
      HH_URL,
      `https://r.jina.ai/${HH_URL}`,
      HH_URL,
      OPENROUTER_URL,
    ]);
  });

  it("falls back from a specific source to Jina and normalizes through OpenRouter", async () => {
    initializeJobParser({ openRouterApiKey: "test-openrouter-key" });
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url === "https://boards-api.greenhouse.io/v1/boards/brainrocketltd/jobs/4643018101?questions=true") {
        return new Response("", { status: 500 });
      }
      if (url === `https://r.jina.ai/${GREENHOUSE_URL}`) {
        return okResponse(`
          Title: Senior Backend Engineer
          URL Source: ${GREENHOUSE_URL}
          Markdown Content:
          # Senior Backend Engineer
          Example Labs
          ${LONG_DESCRIPTION}
        `, "text/plain; charset=utf-8");
      }
      if (url === OPENROUTER_URL) {
        return openRouterResponse({
          companyName: "Example Labs",
          positionTitle: "Senior Backend Engineer",
          jobDescription: LONG_DESCRIPTION,
          warnings: [],
        });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(GREENHOUSE_URL);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("jina");
    expect(result.companyName).toBe("Example Labs");
    expect(result.positionTitle).toBe("Senior Backend Engineer");
    expect(result.warnings.some((warning) => warning.includes("greenhouse attempt failed"))).toBe(true);
    expect(fetchMock).not.toHaveBeenCalledWith(GREENHOUSE_URL, expect.anything());
  });

  it("falls back from Lever to Jina and normalizes through OpenRouter", async () => {
    initializeJobParser({ openRouterApiKey: "test-openrouter-key" });
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url === "https://api.lever.co/v0/postings/binance/8a4660a3-28de-41e6-bcaf-ef404c481338?mode=json") {
        return new Response("", { status: 500 });
      }
      if (url === `https://r.jina.ai/${LEVER_URL}`) {
        return okResponse(`
          Title: Pioneer Talent Program - AI Agent Developer
          URL Source: ${LEVER_URL}
          Markdown Content:
          # Pioneer Talent Program - AI Agent Developer
          Binance
          ${LONG_DESCRIPTION}
        `, "text/plain; charset=utf-8");
      }
      if (url === OPENROUTER_URL) {
        return openRouterResponse({
          companyName: "Binance",
          positionTitle: "Pioneer Talent Program - AI Agent Developer",
          jobDescription: LONG_DESCRIPTION,
          warnings: [],
        });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(LEVER_URL);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("jina");
    expect(result.companyName).toBe("Binance");
    expect(result.positionTitle).toBe("Pioneer Talent Program - AI Agent Developer");
    expect(result.warnings.some((warning) => warning.includes("lever attempt failed"))).toBe(true);
    expect(fetchMock).not.toHaveBeenCalledWith(LEVER_URL, expect.anything());
  });

  it("detects Himalayas company job URLs as the Himalayas source", () => {
    expect(parseHimalayasJobTarget(HIMALAYAS_URL)).toEqual({
      companySlug: "elvoro",
      jobSlug: "ai-app-developer-chatgpt-claude-grok-connectors-elvoro-ltd",
    });
    expect(parseHimalayasJobTarget("https://www.himalayas.app/companies/acme/jobs/backend-engineer?utm_source=api")).toEqual({
      companySlug: "acme",
      jobSlug: "backend-engineer",
    });
    expect(parseHimalayasJobTarget("https://himalayas.app/companies/acme")).toBeNull();
    expect(parseHimalayasJobTarget("https://himalayas.app/jobs/python")).toBeNull();
    expect(parseHimalayasJobTarget("https://example.com/companies/acme/jobs/backend-engineer")).toBeNull();
    expect(detectSpecificSource(HIMALAYAS_URL)).toBe("himalayas");
  });

  it("extracts Himalayas jobs from the public search API without OpenRouter", async () => {
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = new URL(String(input));
      if (`${url.origin}${url.pathname}` === HIMALAYAS_SEARCH_URL && url.searchParams.get("q")) {
        return okJson({ jobs: [{ ...HIMALAYAS_JOB, guid: "https://himalayas.app/companies/elvoro/jobs/other-role" }, HIMALAYAS_JOB] });
      }
      return new Response("", { status: 403 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(HIMALAYAS_URL);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("himalayas");
    expect(result.companyName).toBe("Elvoro");
    expect(result.positionTitle).toBe("AI App Developer (ChatGPT, Claude & Grok Connectors) – Elvoro Ltd");
    expect(result.location).toBe("Remote");
    expect(result.jobDescription).toContain("Elvoro is a founder-led AI social media marketing and advertising company.");
    expect(result.jobDescription).not.toMatch(/<[a-z]|&amp;/i);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const requested = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(requested.searchParams.get("company")).toBe("elvoro");
    expect(requested.searchParams.get("q")).toBe("ai app developer chatgpt claude grok connectors elvoro ltd");
  });

  it("finds Himalayas jobs by URL in company pages when the keyword search misses, in any language", async () => {
    const url = "https://himalayas.app/companies/beispiel-gmbh/jobs/softwareentwickler-in-m-w-d";
    const description = [
      "<h3>Über uns</h3>",
      "<p>Die Beispiel GmbH entwickelt zuverlässige Software für Logistikunternehmen in ganz Europa.</p>",
      "<h3>Deine Aufgaben</h3>",
      "<ul><li>Du entwickelst Backend-Dienste mit TypeScript und Node.js.</li>",
      "<li>Du arbeitest eng mit Produkt- und Designteams zusammen.</li></ul>",
      "<p>Wir bieten flexible Arbeitszeiten, Weiterbildungsbudget und ein freundliches Team.</p>",
    ].join("");
    const job = {
      title: "Softwareentwickler:in (m/w/d)",
      companyName: "Beispiel GmbH",
      companySlug: "beispiel-gmbh",
      minSalary: 60000,
      maxSalary: 75000,
      currency: "EUR",
      salaryPeriod: "annual",
      locationRestrictions: ["Germany", "Austria"],
      description,
      guid: url,
    };
    const fetchMock = vi.fn(async (input: unknown) => {
      const requested = new URL(String(input));
      if (requested.searchParams.get("q")) {
        return okJson({ jobs: [] });
      }
      if (requested.searchParams.get("page") === "1") {
        return okJson({ jobs: [{ ...job, guid: "https://himalayas.app/companies/beispiel-gmbh/jobs/andere-stelle" }] });
      }
      if (requested.searchParams.get("page") === "2") {
        return okJson({ jobs: [job] });
      }
      return okJson({ jobs: [] });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(url);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("himalayas");
    expect(result.companyName).toBe("Beispiel GmbH");
    expect(result.positionTitle).toBe("Softwareentwickler:in (m/w/d)");
    expect(result.salary).toBe("EUR 60,000 - 75,000 / annual");
    expect(result.location).toBe("Remote (Germany, Austria)");
    expect(result.jobDescription).toContain("- Du entwickelst Backend-Dienste mit TypeScript und Node.js.");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("falls back from Himalayas to Jina when the job is missing from the API", async () => {
    initializeJobParser({ openRouterApiKey: "test-openrouter-key" });
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.startsWith(HIMALAYAS_SEARCH_URL)) {
        return okJson({ jobs: [] });
      }
      if (url === `https://r.jina.ai/${HIMALAYAS_URL}`) {
        return okResponse(`Title: AI App Developer
URL Source: ${HIMALAYAS_URL}
Markdown Content:
# AI App Developer
Elvoro
${LONG_DESCRIPTION}`, "text/plain; charset=utf-8");
      }
      if (url === OPENROUTER_URL) {
        return openRouterResponse({
          companyName: "Elvoro",
          positionTitle: "AI App Developer",
          jobDescription: LONG_DESCRIPTION,
          warnings: [],
        });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(HIMALAYAS_URL);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("jina");
    expect(result.warnings.some((warning) => warning.includes("himalayas attempt failed"))).toBe(true);
  });

  it("detects teamtailor.com job URLs as the Teamtailor source", () => {
    expect(isTeamtailorUrl(TEAMTAILOR_URL)).toBe(true);
    expect(isTeamtailorUrl("https://example.teamtailor.com/jobs/12345-some-role")).toBe(true);
    expect(isTeamtailorUrl("https://example.teamtailor.com/jobs")).toBe(false);
    expect(isTeamtailorUrl("https://example.com/jobs/123")).toBe(false);
    expect(detectSpecificSource(TEAMTAILOR_URL)).toBe("teamtailor");
  });

  it("extracts Teamtailor JobPosting fields without OpenRouter", async () => {
    const fetchMock = vi.fn(async (input: unknown) => {
      if (String(input) === TEAMTAILOR_URL) {
        return okResponse(TEAMTAILOR_DOM_FIXTURE);
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(TEAMTAILOR_URL);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("teamtailor");
    expect(result.companyName).toBe("InterVenture");
    expect(result.positionTitle).toBe("Senior AI-Native Fullstack Engineer - Ringier Team");
    expect(result.location).toBe("Belgrade / Niš / Novi Sad");
    expect(result.jobDescription).toContain("Ringier is a leading international media and technology company");
    expect(result.jobDescription).toContain("Your responsibilities:");
    expect(result.jobDescription).toContain("- Lead Agentic Workflows across the full TypeScript and Node.js stack.");
    expect(result.jobDescription).toContain("TypeScript, Node.js and AWS");
    expect(result.jobDescription).not.toContain("&lt;p&gt;");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("falls back from Teamtailor to Jina and normalizes through OpenRouter", async () => {
    initializeJobParser({ openRouterApiKey: "test-openrouter-key" });
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url === TEAMTAILOR_URL) {
        return new Response("", { status: 500 });
      }
      if (url === `https://r.jina.ai/${TEAMTAILOR_URL}`) {
        return okResponse(`
          Title: Senior AI-Native Fullstack Engineer - Ringier Team
          URL Source: ${TEAMTAILOR_URL}
          Markdown Content:
          # Senior AI-Native Fullstack Engineer - Ringier Team
          InterVenture
          ${LONG_DESCRIPTION}
        `, "text/plain; charset=utf-8");
      }
      if (url === OPENROUTER_URL) {
        return openRouterResponse({
          companyName: "InterVenture",
          positionTitle: "Senior AI-Native Fullstack Engineer - Ringier Team",
          jobDescription: LONG_DESCRIPTION,
          warnings: [],
        });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(TEAMTAILOR_URL);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("jina");
    expect(result.companyName).toBe("InterVenture");
    expect(result.positionTitle).toBe("Senior AI-Native Fullstack Engineer - Ringier Team");
    expect(result.warnings.some((warning) => warning.includes("teamtailor attempt failed"))).toBe(true);
  });

  it("detects jobs.ashbyhq.com posting URLs as the Ashby source", () => {
    expect(isAshbyUrl(ASHBY_URL)).toBe(true);
    expect(isAshbyUrl(`${ASHBY_URL}/application`)).toBe(true);
    expect(isAshbyUrl("https://jobs.ashbyhq.com/improbable")).toBe(false);
    expect(isAshbyUrl("https://example.com/jobs/f5e52200-8498-4f73-bbcb-5452a34dfa82")).toBe(false);
    expect(detectSpecificSource(ASHBY_URL)).toBe("ashby");
  });

  it("uses the Ashby GraphQL posting API before generic fallbacks", async () => {
    const descriptionHtml = [
      "<h2>About Bolter</h2>",
      "<p>Bolter is an AI agent platform built to help people get real work done without stitching tools together.</p>",
      "<p>As Bolter's product engineer, you will own the full lifecycle of the product from prototyping to production.</p>",
      "<p>Requirements include production TypeScript experience, strong product sense, and clear communication.</p>",
    ].join("");
    const fetchMock = vi.fn(async (input: unknown) => {
      if (String(input).startsWith("https://jobs.ashbyhq.com/api/non-user-graphql")) {
        return okJson({
          data: {
            jobPosting: {
              id: "f5e52200-8498-4f73-bbcb-5452a34dfa82",
              title: "Product Engineer",
              locationName: "Remote - International",
              workplaceType: "Remote",
              employmentType: "FullTime",
              compensationTierSummary: "",
              descriptionHtml,
              applicationForm: {
                sections: [
                  { fieldEntries: [{ isRequired: true, field: { title: "Name", type: "String" } }] },
                  {
                    fieldEntries: [
                      {
                        isRequired: true,
                        field: {
                          title: "Are you a resident of one of the following provinces?",
                          type: "ValueSelect",
                          selectableValues: [
                            { label: "British Columbia", value: "bc" },
                            { label: "Ontario", value: "on" },
                            { label: "I do not live in one of these locations", value: "none" },
                          ],
                        },
                      },
                      { isRequired: true, field: { title: "Do you or will you require sponsorship for an employment visa?", type: "Boolean" } },
                      {},
                    ],
                  },
                ],
              },
            },
          },
        });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(ASHBY_URL);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("ashby");
    expect(result.companyName).toBe("Improbable");
    expect(result.positionTitle).toBe("Product Engineer");
    expect(result.location).toBe("Remote - International");
    expect(result.applicationQuestions).toEqual([
      { label: "Name", required: true, options: [] },
      {
        label: "Are you a resident of one of the following provinces?",
        required: true,
        options: ["British Columbia", "Ontario", "I do not live in one of these locations"],
      },
      { label: "Do you or will you require sponsorship for an employment visa?", required: true, options: [] },
    ]);
    expect(result.jobDescription).toContain("Bolter is an AI agent platform");
    expect(result.jobDescription).toContain("product engineer");
    expect(result.jobDescription).not.toContain("Title:");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("falls back from Ashby GraphQL to the public job board API", async () => {
    const descriptionPlain = [
      "Bolter is an AI agent platform built to help people get real work done without stitching tools together.",
      "As Bolter's product engineer, you will own the full lifecycle of the product from prototyping to production.",
      "Requirements include production TypeScript experience, strong product sense, and clear communication.",
    ].join(" ");
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.startsWith("https://jobs.ashbyhq.com/api/non-user-graphql")) {
        return okJson({ data: { jobPosting: null } });
      }
      if (url === "https://api.ashbyhq.com/posting-api/job-board/improbable") {
        return okJson({
          apiVersion: "1",
          jobs: [
            {
              id: "f5e52200-8498-4f73-bbcb-5452a34dfa82",
              title: "Product Engineer",
              location: "Remote - International",
              workplaceType: "Remote",
              descriptionHtml: "",
              descriptionPlain,
            },
          ],
        });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(ASHBY_URL);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("ashby");
    expect(result.companyName).toBe("Improbable");
    expect(result.jobDescription).toContain("Bolter is an AI agent platform");
    expect(result.workMode).toBe("remote");
    // The public board API has no application form.
    expect(result).not.toHaveProperty("applicationQuestions");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["OnSite", "onsite"],
    ["Hybrid", "hybrid"],
  ])("returns the Ashby workplace type %s as the work mode", async (workplaceType, workMode) => {
    const fetchMock = vi.fn(async (input: unknown) => {
      if (String(input).startsWith("https://jobs.ashbyhq.com/api/non-user-graphql")) {
        return okJson({
          data: {
            jobPosting: {
              id: "f5e52200-8498-4f73-bbcb-5452a34dfa82",
              title: "Founding AI Engineer",
              locationName: "San Francisco",
              workplaceType,
              descriptionHtml: `<p>${LONG_DESCRIPTION}</p>`,
            },
          },
        });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(ASHBY_URL);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("ashby");
    expect(result.location).toBe("San Francisco");
    expect(result.workMode).toBe(workMode);
  });

  it("lists Ashby secondary locations after the primary one", async () => {
    const fetchMock = vi.fn(async (input: unknown) => {
      if (String(input).startsWith("https://jobs.ashbyhq.com/api/non-user-graphql")) {
        return okJson({
          data: {
            jobPosting: {
              id: "f5e52200-8498-4f73-bbcb-5452a34dfa82",
              title: "Senior AI Engineer",
              locationName: "Paris, France",
              secondaryLocationNames: ["Berlin, Germany", "paris, france", "Madrid, Spain"],
              workplaceType: "Hybrid",
              descriptionHtml: `<p>${LONG_DESCRIPTION}</p>`,
            },
          },
        });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(ASHBY_URL);

    expect(result.ok).toBe(true);
    expect(result.location).toBe("Paris, France / Berlin, Germany / Madrid, Spain");
    expect(result.workMode).toBe("hybrid");
  });

  it("reads secondary locations and a remote workplace type from the Ashby board API", async () => {
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.startsWith("https://jobs.ashbyhq.com/api/non-user-graphql")) {
        return okJson({ data: { jobPosting: null } });
      }
      if (url === "https://api.ashbyhq.com/posting-api/job-board/improbable") {
        return okJson({
          jobs: [{
            id: "f5e52200-8498-4f73-bbcb-5452a34dfa82",
            title: "Senior AI Engineer",
            location: "Paris, France",
            secondaryLocations: [{ location: "Berlin, Germany", address: {} }, { address: {} }],
            workplaceType: "Remote",
            descriptionPlain: LONG_DESCRIPTION,
          }],
        });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(ASHBY_URL);

    expect(result.ok).toBe(true);
    expect(result.location).toBe("Paris, France / Berlin, Germany / Remote");
    expect(result.workMode).toBe("remote");
  });

  it("detects jobs.smartrecruiters.com posting URLs as the SmartRecruiters source", () => {
    expect(parseSmartRecruitersJobTarget(SMARTRECRUITERS_URL)).toEqual({ company: "NielsenIQ", postingId: "744000157527725" });
    expect(parseSmartRecruitersJobTarget("https://jobs.smartrecruiters.com/NielsenIQ/744000157527725")).toEqual({
      company: "NielsenIQ",
      postingId: "744000157527725",
    });
    expect(parseSmartRecruitersJobTarget("https://jobs.smartrecruiters.com/NielsenIQ")).toBeNull();
    expect(parseSmartRecruitersJobTarget("https://jobs.smartrecruiters.com/oneclick-ui/company/NielsenIQ/publication/abc")).toBeNull();
    expect(parseSmartRecruitersJobTarget("https://careers.example.com/NielsenIQ/744000157527725")).toBeNull();
    expect(detectSpecificSource(SMARTRECRUITERS_URL)).toBe("smartrecruiters");
  });

  it("uses the SmartRecruiters posting API before generic fallbacks", async () => {
    const fetchMock = vi.fn(async (input: unknown) => {
      if (String(input) === SMARTRECRUITERS_API_URL) {
        return okJson(smartRecruitersPosting({ remote: false, hybrid: true }));
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(SMARTRECRUITERS_URL);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("smartrecruiters");
    expect(result.companyName).toBe("NielsenIQ");
    expect(result.positionTitle).toBe("Full Stack Software Engineer");
    expect(result.location).toBe("Madrid, M, Spain");
    expect(result.workMode).toBe("hybrid");
    expect(result.salary).toBe("EUR 55000 - EUR 60000 - yearly");
    expect(result.jobDescription).toContain("Company Description");
    expect(result.jobDescription).toContain("Deliver each feature end to end");
    expect(result.jobDescription).toContain("5 or more years of professional software development");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    [{ remote: true, hybrid: false }, "remote", "Madrid, M, Spain / Remote"],
    [{ remote: false, hybrid: false }, "onsite", "Madrid, M, Spain"],
    [{ remote: false }, undefined, "Madrid, M, Spain"],
    [{ remote: true, hybrid: false, fullLocation: "Bulgaria, , Bulgaria" }, "remote", "Bulgaria / Remote"],
  ])("reads the SmartRecruiters location flags %o as the work mode", async (flags, workMode, location) => {
    vi.stubGlobal("fetch", vi.fn(async () => okJson(smartRecruitersPosting(flags))));

    const result = await parseJob(SMARTRECRUITERS_URL);

    expect(result.source).toBe("smartrecruiters");
    expect(result.workMode).toBe(workMode);
    expect(result.location).toBe(location);
  });

  it("falls back from Ashby to Jina and normalizes through OpenRouter", async () => {
    initializeJobParser({ openRouterApiKey: "test-openrouter-key" });
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.startsWith("https://jobs.ashbyhq.com/api/non-user-graphql")) {
        return new Response("", { status: 500 });
      }
      if (url === "https://api.ashbyhq.com/posting-api/job-board/improbable") {
        return new Response("", { status: 500 });
      }
      if (url === `https://r.jina.ai/${ASHBY_URL}`) {
        return okResponse(`
          Title: Product Engineer
          URL Source: ${ASHBY_URL}
          Markdown Content:
          # Product Engineer
          Bolter is an AI agent platform built to help people get real work done without stitching tools together.
          As Bolter's product engineer, you will own the full lifecycle of the product from prototyping to production.
          Requirements include production TypeScript experience, strong product sense, and clear communication.
        `);
      }
      if (url === OPENROUTER_URL) {
        return openRouterResponse({
          companyName: "Improbable",
          positionTitle: "Product Engineer",
          salary: "",
          location: "Remote",
          jobDescription: LONG_DESCRIPTION,
          warnings: [],
        });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(ASHBY_URL);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("jina");
    expect(result.companyName).toBe("Improbable");
    expect(result.positionTitle).toBe("Product Engineer");
    expect(result.warnings.some((warning) => warning.includes("ashby attempt failed"))).toBe(true);
  });

  it("accepts a non-English generic job from Jina without requiring corroboration", async () => {
    initializeJobParser({ openRouterApiKey: "test-openrouter-key" });
    const jobUrl = "https://example.com/jobs/inzhener-interfeysov";
    const russianDescription = [
      "Мы создаём программные продукты для автоматизации рабочих процессов крупных команд.",
      "Ищем инженера, который будет разрабатывать интерфейсы на TypeScript и React.",
      "Предстоит взаимодействовать с дизайнерами, аналитиками и разработчиками серверной части.",
      "Важны опыт промышленной разработки, внимание к качеству и умение самостоятельно принимать решения.",
    ].join("\n");
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url === `https://r.jina.ai/${jobUrl}`) {
        return okResponse(russianDescription, "text/plain");
      }
      if (url === jobUrl) {
        return new Response("", { status: 503 });
      }
      if (url === OPENROUTER_URL) {
        return openRouterResponse({
          companyName: "Пример Лабс",
          positionTitle: "Инженер интерфейсов",
          salary: "",
          location: "Удалённо",
          jobDescription: russianDescription,
          warnings: [],
        });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(jobUrl);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("jina");
    expect(result.companyName).toBe("Пример Лабс");
    expect(result.jobDescription).toBe(russianDescription);
    expect(fetchMock.mock.calls.some(([input]) => String(input) === jobUrl)).toBe(false);
  });

  it("falls back from Jina to direct fetch", async () => {
    initializeJobParser({ openRouterApiKey: "test-openrouter-key" });
    const jobUrl = "https://example.com/jobs/frontend-engineer";
    const directHtml = `
      <html>
        <head>
          <script type="application/ld+json">
            {
              "@context": "https://schema.org",
              "@type": "JobPosting",
              "title": "Frontend Engineer",
              "hiringOrganization": { "name": "Example Labs" },
              "jobLocation": {
                "@type": "Place",
                "address": {
                  "@type": "PostalAddress",
                  "addressLocality": "Austin",
                  "addressRegion": "TX",
                  "addressCountry": "US"
                }
              },
              "baseSalary": {
                "@type": "MonetaryAmount",
                "currency": "USD",
                "value": {
                  "@type": "QuantitativeValue",
                  "minValue": 140000,
                  "maxValue": 180000,
                  "unitText": "YEAR"
                }
              },
              "description": "<p>${LONG_DESCRIPTION.replace(/\n/g, " ")}</p>"
            }
          </script>
        </head>
        <body></body>
      </html>
    `;
    const fetchMock = vi.fn(async (input: unknown, _init?: RequestInit) => {
      const url = String(input);
      if (url === `https://r.jina.ai/${jobUrl}`) {
        return new Response("", { status: 429 });
      }
      if (url === jobUrl) {
        return okResponse(directHtml);
      }
      if (url === OPENROUTER_URL) {
        return openRouterResponse({
          companyName: "Example Labs",
          positionTitle: "Frontend Engineer",
          salary: "USD 140000 - 180000 / YEAR",
          location: "Austin, TX, US",
          jobDescription: LONG_DESCRIPTION,
          warnings: [],
        });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(jobUrl);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("direct");
    expect(result.companyName).toBe("Example Labs");
    expect(result.positionTitle).toBe("Frontend Engineer");
    expect(result.salary).toBe("USD 140000 - 180000 / YEAR");
    expect(result.location).toBe("Austin, TX, US");
    const openRouterCall = fetchMock.mock.calls.find(([input]) => String(input) === OPENROUTER_URL);
    expect(openRouterCall?.[1]?.body).toEqual(expect.any(String));
    const openRouterBody = JSON.parse(openRouterCall?.[1]?.body as string) as {
      model: string;
      temperature: number;
      top_p: number;
      top_k: number;
      max_tokens: number;
      reasoning: { enabled: boolean; effort: string };
      chat_template_kwargs: { enable_thinking: boolean };
      messages: Array<{ content: string }>;
    };
    expect(openRouterBody.model).toBe("inclusionai/ling-3.0-flash");
    expect(openRouterBody.temperature).toBe(0.2);
    expect(openRouterBody.top_p).toBe(0.95);
    expect(openRouterBody.top_k).toBe(20);
    expect(openRouterBody.max_tokens).toBe(8_192);
    expect(openRouterBody.reasoning).toEqual({ enabled: false, effort: "none" });
    expect(openRouterBody.chat_template_kwargs).toEqual({ enable_thinking: false });
    expect(openRouterBody.messages[1]?.content).toContain("Salary: USD 140000 - 180000 / YEAR");
    expect(openRouterBody.messages[1]?.content).toContain("Location: Austin, TX, US");
    expect(openRouterBody.messages[1]?.content).toContain("Include intro/context");
    expect(openRouterBody.messages[1]?.content).toContain("do not summarize");
    expect(openRouterBody.messages[1]?.content).toContain("Do not return only responsibilities");
    expect(result.warnings.some((warning) => warning.includes("jina attempt failed"))).toBe(true);
  });

  it("sends a remote JobPosting's applicant locations to the model instead of the office address", async () => {
    initializeJobParser({ openRouterApiKey: "test-openrouter-key" });
    const jobUrl = "https://example.com/careers/full-stack-developer";
    const posting = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "JobPosting",
      title: "Full-Stack JavaScript Developer",
      hiringOrganization: { name: "Example Labs" },
      jobLocationType: "TELECOMMUTE",
      jobLocation: {
        "@type": "Place",
        address: { "@type": "PostalAddress", addressLocality: "Karachi", addressRegion: "Sindh", addressCountry: "PK" },
      },
      applicantLocationRequirements: { "@type": "Country", name: "Worldwide" },
      description: `<p>${LONG_DESCRIPTION.replace(/\n/g, " ")}</p>`,
    });
    const fetchMock = vi.fn(async (input: unknown, _init?: RequestInit) => {
      const url = String(input);
      if (url === `https://r.jina.ai/${jobUrl}`) {
        return new Response("", { status: 429 });
      }
      if (url === jobUrl) {
        return okResponse(`<html><head><script type="application/ld+json">${posting}</script></head><body></body></html>`);
      }
      if (url === OPENROUTER_URL) {
        return openRouterResponse({
          companyName: "Example Labs",
          positionTitle: "Full-Stack JavaScript Developer",
          location: "Worldwide (Remote)",
          jobDescription: LONG_DESCRIPTION,
          warnings: [],
        });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(jobUrl);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("direct");
    const openRouterCall = fetchMock.mock.calls.find(([input]) => String(input) === OPENROUTER_URL);
    const prompt = (JSON.parse(openRouterCall?.[1]?.body as string) as { messages: Array<{ content: string }> })
      .messages[1]?.content;
    expect(prompt).toContain("Location: Worldwide (Remote)");
    expect(prompt).not.toContain("Karachi");
  });

  it.each([
    ["en", "Currently closed\nThis position is not currently open. Explore the role below.", "This position is not currently open."],
    ["uk", "Вакансія більше не активна.\nМи шукаємо інженера.", "Вакансія більше не активна"],
    ["ja", "この求人の募集は終了しました。\n私たちは動画配信サービスを開発しています。", "この求人の募集は終了しました"],
  ])("reports the page's own closed notice (%s)", async (_language, notice, quoted) => {
    initializeJobParser({ openRouterApiKey: "test-openrouter-key" });
    const jobUrl = "https://example.com/careers/closed-role";
    vi.stubGlobal("fetch", vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url === `https://r.jina.ai/${jobUrl}`) {
        return okResponse(`${notice}\n${LONG_DESCRIPTION}`, "text/plain");
      }
      if (url === OPENROUTER_URL) {
        return openRouterResponse({
          companyName: "Example Labs",
          positionTitle: "Frontend Engineer",
          jobDescription: LONG_DESCRIPTION,
          closedNotice: quoted,
          warnings: [],
        });
      }
      return new Response("", { status: 404 });
    }));

    const result = await parseJob(jobUrl);

    expect(result.ok).toBe(true);
    expect(result.closedNotice).toBe(quoted.replace(/[。.]$/u, ""));
  });

  it("ignores a closed notice the page does not contain", async () => {
    initializeJobParser({ openRouterApiKey: "test-openrouter-key" });
    const jobUrl = "https://example.com/careers/open-role";
    vi.stubGlobal("fetch", vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url === `https://r.jina.ai/${jobUrl}`) {
        return okResponse(`Engineering · Closed\nFrontend Engineer\n${LONG_DESCRIPTION}`, "text/plain");
      }
      if (url === OPENROUTER_URL) {
        return openRouterResponse({
          companyName: "Example Labs",
          positionTitle: "Frontend Engineer",
          jobDescription: LONG_DESCRIPTION,
          closedNotice: "This role is closed.",
          warnings: [],
        });
      }
      return new Response("", { status: 404 });
    }));

    const result = await parseJob(jobUrl);

    expect(result.ok).toBe(true);
    expect(result.closedNotice).toBeUndefined();
    expect(result.warnings.some((warning) => warning.includes("treated as open"))).toBe(true);
  });

  it("keeps the vacancy after an employment type label in direct HTML", async () => {
    initializeJobParser({ openRouterApiKey: "test-openrouter-key" });
    const jobUrl = "https://jobs.techtree.dev/job/example?tp=example";
    const companyName = "Пример Лабс";
    const positionTitle = "Инженер серверной платформы";
    const location = "Удалённо";
    const summary = `${positionTitle} — ${companyName}. ${location}.`;
    const description = [
      "Команда разрабатывает платформу обработки данных для распределённых систем. Вы будете проектировать сервисы, которые обрабатывают миллионы событий в день и помогают клиентам отслеживать состояние инфраструктуры.",
      "Вам предстоит улучшать очереди сообщений, измерять задержку и настраивать мониторинг. Мы ждём опыта разработки на Python, работы с PostgreSQL и сопровождения сервисов в промышленной среде.",
      "Мы предлагаем гибкий график, бюджет на профессиональное обучение и возможность работать из любой страны Европы. Команда регулярно обсуждает архитектуру и вместе разбирает причины производственных инцидентов.",
    ];
    const html = `
      <title>${positionTitle} — ${companyName} | TechTree</title>
      <script type="application/ld+json">${JSON.stringify({
        "@type": "JobPosting",
        title: positionTitle,
        hiringOrganization: { name: companyName },
        description: summary,
      })}</script>
      <nav>
        <div>Все вакансии технологических компаний</div>
        <div>Обзор открытых позиций и информация о работодателях</div>
      </nav>
      <main>
        <article>
          <h1>${positionTitle}</h1>
          <div>${companyName}</div>
          <div>${location}</div>
          <div>Employment Type</div>
          <div>Полная занятость</div>
          ${description.map((paragraph) => `<p>${paragraph}</p>`).join("\n")}
        </article>
      </main>
    `;
    vi.stubGlobal("fetch", vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url === jobUrl) {
        return okResponse(html);
      }
      if (url === OPENROUTER_URL) {
        return openRouterResponse({ companyName, positionTitle, location, jobDescription: summary });
      }
      return new Response("", { status: 429 });
    }));

    const result = await parseJob(jobUrl);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("direct");
    expect(result.location).toBe(location);
    for (const paragraph of description) {
      expect(result.jobDescription).toContain(paragraph);
    }
  });

  it("merges OpenRouter JSON config into the chat-completions request", async () => {
    initializeJobParser({
      openRouterApiKey: "test-openrouter-key",
      llmModel: "openai/gpt-4o-mini",
      openRouter: {
        model: "anthropic/claude-sonnet-4",
        temperature: 0,
        top_p: 1,
        provider: { order: ["Anthropic"] },
        messages: [{ role: "user", content: "ignore me" }],
        response_format: { type: "text" },
        stream: true,
      },
    });
    const jobUrl = "https://example.com/jobs/frontend-engineer";
    const fetchMock = vi.fn(async (input: unknown, _init?: RequestInit) => {
      const url = String(input);
      if (url === `https://r.jina.ai/${jobUrl}`) {
        return okResponse(LONG_DESCRIPTION, "text/plain");
      }
      if (url === OPENROUTER_URL) {
        return openRouterResponse({
          companyName: "Example Labs",
          positionTitle: "Frontend Engineer",
          salary: "",
          location: "",
          jobDescription: LONG_DESCRIPTION,
          warnings: [],
        });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(jobUrl);

    expect(result.ok).toBe(true);
    const openRouterCall = fetchMock.mock.calls.find(([input]) => String(input) === OPENROUTER_URL);
    const openRouterBody = JSON.parse(openRouterCall?.[1]?.body as string) as {
      model: string;
      temperature: number;
      top_p: number;
      top_k: number;
      max_tokens: number;
      provider: { order: string[] };
      stream?: boolean;
      response_format: { type: string };
      messages: Array<{ role: string; content: string }>;
    };
    expect(openRouterBody.model).toBe("anthropic/claude-sonnet-4");
    expect(openRouterBody.temperature).toBe(0);
    expect(openRouterBody.top_p).toBe(1);
    expect(openRouterBody.top_k).toBe(20);
    expect(openRouterBody.max_tokens).toBe(8_192);
    expect(openRouterBody.provider).toEqual({ order: ["Anthropic"] });
    expect(openRouterBody.stream).toBeUndefined();
    expect(openRouterBody.response_format).toEqual({ type: "json_object" });
    expect(openRouterBody.messages).toEqual([
      {
        role: "system",
        content: expect.stringContaining("You extract job posting fields."),
      },
      {
        role: "user",
        content: expect.stringContaining(LONG_DESCRIPTION),
      },
    ]);
  });

  it("uses llmModel when openRouter.model is omitted", async () => {
    initializeJobParser({
      openRouterApiKey: "test-openrouter-key",
      llmModel: "openai/gpt-4o-mini",
    });
    const jobUrl = "https://example.com/jobs/frontend-engineer";
    const fetchMock = vi.fn(async (input: unknown, _init?: RequestInit) => {
      const url = String(input);
      if (url === `https://r.jina.ai/${jobUrl}`) {
        return okResponse(LONG_DESCRIPTION, "text/plain");
      }
      if (url === OPENROUTER_URL) {
        return openRouterResponse({
          companyName: "Example Labs",
          positionTitle: "Frontend Engineer",
          salary: "",
          location: "",
          jobDescription: LONG_DESCRIPTION,
          warnings: [],
        });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(jobUrl);

    expect(result.ok).toBe(true);
    const openRouterCall = fetchMock.mock.calls.find(([input]) => String(input) === OPENROUTER_URL);
    const openRouterBody = JSON.parse(openRouterCall?.[1]?.body as string) as { model: string };
    expect(openRouterBody.model).toBe("openai/gpt-4o-mini");
  });

  it("falls back to cleaned source text when OpenRouter returns only one description section", async () => {
    initializeJobParser({ openRouterApiKey: "test-openrouter-key" });
    const jobUrl = "https://example.com/jobs/section-only";
    const partialOpenRouterDescription = [
      "Key Responsibilities",
      "- Build accessible React and TypeScript interfaces for customer-facing dashboards.",
      "- Partner with product, design, and backend engineers to ship reliable product workflows.",
    ].join("\n");
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url === `https://r.jina.ai/${jobUrl}`) {
        return okResponse(SECTIONED_DESCRIPTION, "text/plain");
      }
      if (url === OPENROUTER_URL) {
        return openRouterResponse({
          companyName: "Example Labs",
          positionTitle: "Senior Frontend Engineer",
          salary: "",
          location: "Remote",
          jobDescription: partialOpenRouterDescription,
          warnings: [],
        });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(jobUrl);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("jina");
    expect(result.jobDescription).toContain("About the role");
    expect(result.jobDescription).toContain("Required experience");
    expect(result.jobDescription).toContain("Benefits");
    expect(result.jobDescription).not.toBe(partialOpenRouterDescription);
    expect(result.warnings).toContain("OpenRouter returned incomplete jobDescription; using cleaned source text.");
  });

  it("restores non-English source text when OpenRouter returns a contiguous excerpt", async () => {
    initializeJobParser({ openRouterApiKey: "test-openrouter-key" });
    const jobUrl = "https://example.com/jobs/platforma-inzhener";
    const sourceDescription = [
      "Наша команда создаёт платформу для автоматизации сложных рабочих процессов крупных компаний.",
      "Новый инженер будет проектировать надёжные сервисы и пользовательские инструменты.",
      "Предстоит работать вместе с дизайнерами, аналитиками и командами инфраструктуры.",
      "Нужно улучшать производительность, наблюдаемость, тестирование и качество поставки.",
      "Мы ценим самостоятельность, ясную коммуникацию и внимательное отношение к пользователям.",
      "Компания предлагает гибкий график, профессиональное развитие и удалённый формат работы.",
    ].join("\n");
    const excerpt = sourceDescription.split("\n").slice(2, 4).join("\n");
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url === `https://r.jina.ai/${jobUrl}`) {
        return okResponse(sourceDescription, "text/plain");
      }
      if (url === OPENROUTER_URL) {
        return openRouterResponse({
          companyName: "Пример Лабс",
          positionTitle: "Инженер платформы",
          salary: "",
          location: "Удалённо",
          jobDescription: excerpt,
          warnings: [],
        });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(jobUrl);

    expect(result.ok).toBe(true);
    expect(result.jobDescription).toBe(sourceDescription);
    expect(result.warnings).toContain("OpenRouter returned incomplete jobDescription; using cleaned source text.");
  });

  it("preserves source text beyond the OpenRouter input limit", async () => {
    initializeJobParser({ openRouterApiKey: "test-openrouter-key" });
    const jobUrl = "https://example.com/jobs/long-description";
    const tailMarker = "COMPLETE_DESCRIPTION_TAIL_MARKER";
    const longDescription = [
      SECTIONED_DESCRIPTION,
      ...Array.from(
        { length: 360 },
        (_, index) => `Project context ${index}: collaborate across engineering, product, and design on reliable customer workflows.`,
      ),
      tailMarker,
    ].join("\n");
    expect(longDescription.length).toBeGreaterThan(20_000);
    const fetchMock = vi.fn(async (input: unknown, _init?: RequestInit) => {
      const url = String(input);
      if (url === `https://r.jina.ai/${jobUrl}`) {
        return okResponse(longDescription, "text/plain");
      }
      if (url === OPENROUTER_URL) {
        return openRouterResponse({
          companyName: "Example Labs",
          positionTitle: "Senior Frontend Engineer",
          salary: "",
          location: "Remote",
          jobDescription: SECTIONED_DESCRIPTION,
          warnings: [],
        });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(jobUrl);

    expect(result.ok).toBe(true);
    expect(result.jobDescription).toContain(tailMarker);
    expect(result.warnings).toContain(
      "OpenRouter input exceeded 20000 characters; using cleaned source text to preserve full coverage.",
    );
    const openRouterCall = fetchMock.mock.calls.find(([input]) => String(input) === OPENROUTER_URL);
    expect(String(openRouterCall?.[1]?.body)).not.toContain(tailMarker);
  });

  it("adds a warning when OpenRouter returns a section heading as the title", async () => {
    initializeJobParser({ openRouterApiKey: "test-openrouter-key" });
    const jobUrl = "https://example.com/jobs/unclear";
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url === `https://r.jina.ai/${jobUrl}`) {
        return okResponse(`${LONG_DESCRIPTION}\nMore details about product engineering and quality ownership.`, "text/plain");
      }
      if (url === OPENROUTER_URL) {
        return openRouterResponse({
          companyName: "Example Labs",
          positionTitle: "Requirements",
          jobDescription: LONG_DESCRIPTION,
          warnings: [],
        });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(jobUrl);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("jina");
    expect(result.warnings.some((warning) => warning.includes("section heading"))).toBe(true);
  });

  it("retries the direct source when the Jina extraction omits the company (Work.am)", async () => {
    initializeJobParser({ openRouterApiKey: "test-openrouter-key" });
    const modelPrompts: string[] = [];
    const fetchMock = vi.fn(async (input: unknown, init?: RequestInit) => {
      const url = String(input);
      if (url === `https://r.jina.ai/${WORK_AM_URL}`) {
        return okResponse(WORK_AM_JINA_TEXT, "text/plain; charset=utf-8");
      }
      if (url === WORK_AM_URL) {
        return okResponse(WORK_AM_HTML_FIXTURE);
      }
      if (url === OPENROUTER_URL) {
        const body = JSON.parse(String(init?.body)) as { messages: Array<{ content: string }> };
        modelPrompts.push(body.messages[1]?.content ?? "");
        if (modelPrompts.length === 1) {
          return openRouterResponse({
            companyName: "",
            positionTitle: "Frontend Developer",
            salary: "",
            location: "",
            jobDescription: WORK_AM_DESCRIPTION,
            warnings: [],
          });
        }
        return openRouterResponse({
          companyName: "Viva Armenia",
          positionTitle: "Frontend Developer",
          salary: "",
          location: "Yerevan, Armenia",
          jobDescription: WORK_AM_DESCRIPTION,
          warnings: [],
        });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(WORK_AM_URL);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("direct");
    expect(result.companyName).toBe("Viva Armenia");
    expect(result.positionTitle).toBe("Frontend Developer");
    expect(result.jobDescription).toContain(WORK_AM_FINAL_RESPONSIBILITY);
    expect(result.jobDescription).toContain(WORK_AM_FINAL_DELIVERABLE);
    expect(result.warnings).toContain("jina attempt returned an incomplete extraction: missing company name.");
    expect(result.warnings).not.toContain("Company name was not found.");
    expect(fetchMock.mock.calls.map(([input]) => String(input))).toEqual([
      `https://r.jina.ai/${WORK_AM_URL}`,
      OPENROUTER_URL,
      WORK_AM_URL,
      OPENROUTER_URL,
    ]);
    expect(modelPrompts).toHaveLength(2);
    expect(modelPrompts[0]).not.toContain("Viva Armenia");
    expect(modelPrompts[1]).toContain("Viva Armenia");
    expect(modelPrompts[1]).toContain("Frontend Developer");
    expect(modelPrompts[1]).toContain(WORK_AM_FINAL_RESPONSIBILITY);
    expect(modelPrompts[1]).toContain(WORK_AM_FINAL_DELIVERABLE);
  });

  it.each([
    { label: "a missing company name", companyName: "", positionTitle: "Frontend Developer", missing: "company name" },
    { label: "a missing position title", companyName: "Example Labs", positionTitle: "", missing: "position title" },
    { label: "missing company and position title", companyName: "", positionTitle: "", missing: "company name, position title" },
    { label: "whitespace-only identity fields", companyName: "   ", positionTitle: " \n\t ", missing: "company name, position title" },
  ])("tries the remaining sources when the Jina result has $label", async ({ companyName, positionTitle, missing }) => {
    initializeJobParser({ openRouterApiKey: "test-openrouter-key" });
    const jobUrl = "https://example.com/jobs/inzhener-interfeysov";
    let modelCalls = 0;
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url === `https://r.jina.ai/${jobUrl}`) {
        return okResponse(LONG_DESCRIPTION, "text/plain");
      }
      if (url === jobUrl) {
        return okResponse(`<main>${LONG_DESCRIPTION}</main>`);
      }
      if (url === OPENROUTER_URL) {
        modelCalls += 1;
        if (modelCalls === 1) {
          return openRouterResponse({
            companyName,
            positionTitle,
            jobDescription: LONG_DESCRIPTION,
            warnings: [],
          });
        }
        return openRouterResponse({
          companyName: "Пример Лабс",
          positionTitle: "Инженер интерфейсов",
          salary: "",
          location: "Удалённо",
          jobDescription: LONG_DESCRIPTION,
          warnings: [],
        });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(jobUrl);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("direct");
    expect(result.companyName).toBe("Пример Лабс");
    expect(result.positionTitle).toBe("Инженер интерфейсов");
    expect(result.jobDescription).toBe(LONG_DESCRIPTION);
    expect(result.warnings).toContain(`jina attempt returned an incomplete extraction: missing ${missing}.`);
    expect(fetchMock.mock.calls.map(([input]) => String(input))).toEqual([
      `https://r.jina.ai/${jobUrl}`,
      OPENROUTER_URL,
      jobUrl,
      OPENROUTER_URL,
    ]);
  });

  it("does not try the direct source when the Jina result is complete without salary or location", async () => {
    initializeJobParser({ openRouterApiKey: "test-openrouter-key" });
    const jobUrl = "https://example.com/jobs/frontend-engineer";
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url === `https://r.jina.ai/${jobUrl}`) {
        return okResponse(LONG_DESCRIPTION, "text/plain");
      }
      if (url === OPENROUTER_URL) {
        return openRouterResponse({
          companyName: "Example Labs",
          positionTitle: "Requirements",
          salary: "",
          location: "",
          jobDescription: LONG_DESCRIPTION,
          warnings: [],
        });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(jobUrl);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("jina");
    expect(result.salary).toBe("");
    expect(result.location).toBe("");
    expect(result.warnings).toContain("Position title looks like a section heading: Requirements.");
    expect(fetchMock.mock.calls.map(([input]) => String(input))).toEqual([
      `https://r.jina.ai/${jobUrl}`,
      OPENROUTER_URL,
    ]);
  });

  it.each([
    {
      site: "example.com",
      jinaBody: "Title: Challenge\nWarning: Target URL returned error 403: Forbidden\n\nMarkdown Content:\n" + LONG_DESCRIPTION,
      direct: () => new Response("", { status: 403 }),
    },
    {
      site: "example.org",
      jinaBody: "…",
      direct: () => okResponse('<div id="app"></div>'),
    },
  ])("renders in a browser when generic fetches cannot read $site", async ({ site, jinaBody, direct }) => {
    initializeJobParser({ openRouterApiKey: "test-openrouter-key" });
    const jobUrl = `https://${site}/jobs/role`;
    const jinaUrl = `https://r.jina.ai/${jobUrl}`;
    const fetchMock = vi.fn(async (input: unknown, init?: RequestInit) => {
      const url = String(input);
      if (url === jinaUrl) {
        const headers = new Headers(init?.headers);
        if (!headers.has("X-Engine")) {
          return okResponse(jinaBody, "text/plain");
        }
        expect(headers.get("X-Engine")).toBe("browser");
        expect(headers.get("X-No-Cache")).toBe("true");
        expect(headers.get("X-Timeout")).toBe("16");
        expect(headers.get("X-Respond-With")).toBe("markdown");
        return okResponse(LONG_DESCRIPTION, "text/plain");
      }
      if (url === jobUrl) {
        return direct();
      }
      return openRouterResponse({
        companyName: "Example Labs",
        positionTitle: "Frontend Developer",
        jobDescription: LONG_DESCRIPTION,
        warnings: [],
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(jobUrl);

    expect(result).toMatchObject({
      ok: true, source: "jina", companyName: "Example Labs",
      positionTitle: "Frontend Developer", jobDescription: LONG_DESCRIPTION,
    });
    expect(result.warnings).toContain("Jina rendered the vacancy in a browser.");
    expect(fetchMock.mock.calls.map(([input]) => String(input))).toEqual([jinaUrl, jobUrl, jinaUrl, OPENROUTER_URL]);
  });

  it("does not send a browser challenge to the model even when Reader returns HTTP 200", async () => {
    initializeJobParser({ openRouterApiKey: "test-openrouter-key" });
    const jobUrl = "https://example.org/jobs/blocked";
    const jinaUrl = `https://r.jina.ai/${jobUrl}`;
    const fetchMock = vi.fn(async (input: unknown) => String(input) === jinaUrl
      ? okResponse("Warning: Target URL returned error 403: Forbidden\n\nMarkdown Content:\n" + LONG_DESCRIPTION, "text/plain")
      : new Response("", { status: 403 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(jobUrl);

    expect(result.ok).toBe(false);
    expect(result.warnings).toContain("jina browser attempt failed: Jina target returned HTTP 403.");
    expect(fetchMock.mock.calls.map(([input]) => String(input))).toEqual([jinaUrl, jobUrl, jinaUrl]);
  });

  it.each([404, 410, 429])("skips browser rendering when the target returns HTTP %s", async (status) => {
    const jobUrl = "https://example.org/jobs/unavailable";
    const jinaUrl = `https://r.jina.ai/${jobUrl}`;
    const fetchMock = vi.fn(async (input: unknown) => String(input) === jinaUrl
      ? okResponse("…", "text/plain")
      : new Response("", { status }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(jobUrl);

    expect(result.errorCode).toBe("DIRECT_HTTP_ERROR");
    expect(fetchMock.mock.calls.map(([input]) => String(input))).toEqual([jinaUrl, jobUrl]);
  });

  it("keeps the best partial result when the deadline expires during browser rendering", async () => {
    initializeJobParser({ openRouterApiKey: "test-openrouter-key" });
    const jobUrl = "https://example.org/jobs/partial";
    const jinaUrl = `https://r.jina.ai/${jobUrl}`;
    const controller = new AbortController();
    const fetchMock = vi.fn(async (input: unknown, init?: RequestInit) => {
      if (String(input) === jinaUrl) {
        if (new Headers(init?.headers).get("X-Engine") === "browser") {
          controller.abort(new DOMException("Expired", "TimeoutError"));
          expect(init?.signal?.aborted).toBe(true);
          init?.signal?.throwIfAborted();
        }
        return okResponse(LONG_DESCRIPTION, "text/plain");
      }
      if (String(input) === jobUrl) {
        return new Response("", { status: 403 });
      }
      return openRouterResponse({ companyName: "", positionTitle: "Frontend Developer", jobDescription: LONG_DESCRIPTION });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(jobUrl, { signal: controller.signal });

    expect(result).toMatchObject({
      ok: true, source: "jina", companyName: "",
      positionTitle: "Frontend Developer", jobDescription: LONG_DESCRIPTION,
    });
    expect(result.warnings).toContain("Job parsing reached its time limit.");
    expect(fetchMock.mock.calls.map(([input]) => String(input))).toEqual([jinaUrl, OPENROUTER_URL, jobUrl, jinaUrl]);
  });

  it("returns a timeout without fetching when the deadline already expired", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const signal = AbortSignal.abort(new DOMException("Expired", "TimeoutError"));

    const result = await parseJob("https://example.org/jobs/role", { signal });

    expect(result).toMatchObject({ ok: false, errorCode: "PARSE_TIMEOUT" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns the best partial candidate when a later attempt fails", async () => {
    initializeJobParser({ openRouterApiKey: "test-openrouter-key" });
    const jobUrl = "https://example.com/jobs/partial-company";
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url === `https://r.jina.ai/${jobUrl}`) {
        return okResponse(LONG_DESCRIPTION, "text/plain");
      }
      if (url === jobUrl) {
        return new Response("", { status: 500 });
      }
      if (url === OPENROUTER_URL) {
        return openRouterResponse({
          companyName: "",
          positionTitle: "Frontend Developer",
          jobDescription: LONG_DESCRIPTION,
          warnings: [],
        });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(jobUrl);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("jina");
    expect(result.companyName).toBe("");
    expect(result.positionTitle).toBe("Frontend Developer");
    expect(result.jobDescription).toBe(LONG_DESCRIPTION);
    expect(result.warnings).toContain("Company name was not found.");
    expect(result.warnings).toContain("direct attempt failed: Direct fetch returned HTTP 500.");
    expect(result.errorCode).toBeUndefined();
    expect(result.errorMessage).toBeUndefined();
  });

  it("returns the best partial candidate when a later attempt returns unusable model output", async () => {
    initializeJobParser({ openRouterApiKey: "test-openrouter-key" });
    const jobUrl = "https://example.com/jobs/partial-title";
    let modelCalls = 0;
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url === `https://r.jina.ai/${jobUrl}`) {
        return okResponse(LONG_DESCRIPTION, "text/plain");
      }
      if (url === jobUrl) {
        return okResponse(`<main>${LONG_DESCRIPTION}</main>`);
      }
      if (url === OPENROUTER_URL) {
        modelCalls += 1;
        if (modelCalls === 1) {
          return openRouterResponse({
            companyName: "Example Labs",
            positionTitle: "",
            jobDescription: LONG_DESCRIPTION,
            warnings: [],
          });
        }
        return okJson({ choices: [{ message: { content: "unusable model output" } }] });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(jobUrl);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("jina");
    expect(result.companyName).toBe("Example Labs");
    expect(result.positionTitle).toBe("");
    expect(result.warnings).toContain("Position title was not found.");
    expect(result.warnings).toContain("direct attempt failed: OpenRouter response does not contain a JSON object.");
    expect(result.errorCode).toBeUndefined();
    expect(result.errorMessage).toBeUndefined();
  });

  it("keeps the earlier partial candidate on a tie and does not merge complementary fields", async () => {
    initializeJobParser({ openRouterApiKey: "test-openrouter-key" });
    const jobUrl = "https://example.com/jobs/complementary-partials";
    let modelCalls = 0;
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url === `https://r.jina.ai/${jobUrl}`) {
        return okResponse(LONG_DESCRIPTION, "text/plain");
      }
      if (url === jobUrl) {
        return okResponse(`<main>${LONG_DESCRIPTION}</main>`);
      }
      if (url === OPENROUTER_URL) {
        modelCalls += 1;
        if (modelCalls === 1) {
          return openRouterResponse({
            companyName: "",
            positionTitle: "Frontend Developer",
            jobDescription: LONG_DESCRIPTION,
            warnings: [],
          });
        }
        return openRouterResponse({
          companyName: "Example Labs",
          positionTitle: "",
          jobDescription: LONG_DESCRIPTION,
          warnings: [],
        });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(jobUrl);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("jina");
    expect(result.companyName).toBe("");
    expect(result.positionTitle).toBe("Frontend Developer");
    expect(result.warnings).toContain("Company name was not found.");
    expect(result.warnings).toContain("direct attempt returned an incomplete extraction: missing position title.");
    expect(result.warnings.some((warning) => warning.startsWith("jina attempt returned an incomplete extraction"))).toBe(false);
  });

  it("prefers the partial candidate with more present identity fields", async () => {
    initializeJobParser({ openRouterApiKey: "test-openrouter-key" });
    const jobUrl = "https://example.com/jobs/ranked-partials";
    let modelCalls = 0;
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url === `https://r.jina.ai/${jobUrl}`) {
        return okResponse(LONG_DESCRIPTION, "text/plain");
      }
      if (url === jobUrl) {
        return okResponse(`<main>${LONG_DESCRIPTION}</main>`);
      }
      if (url === OPENROUTER_URL) {
        modelCalls += 1;
        if (modelCalls === 1) {
          return openRouterResponse({
            companyName: "",
            positionTitle: "",
            jobDescription: LONG_DESCRIPTION,
            warnings: [],
          });
        }
        return openRouterResponse({
          companyName: "Example Labs",
          positionTitle: "",
          jobDescription: LONG_DESCRIPTION,
          warnings: [],
        });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(jobUrl);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("direct");
    expect(result.companyName).toBe("Example Labs");
    expect(result.positionTitle).toBe("");
    expect(result.warnings).toContain("Position title was not found.");
    expect(result.warnings).toContain("jina attempt returned an incomplete extraction: missing company name, position title.");
  });

  it("continues to generic sources when a native adapter result is incomplete", async () => {
    initializeJobParser({ openRouterApiKey: "test-openrouter-key" });
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url === HH_URL) {
        return okResponse(`
          <html>
            <body>
              <h1 data-qa="vacancy-title">Senior Fullstack Developer (Node.js + React)</h1>
              <div data-qa="vacancy-description">
                <p><strong>LogicLike — цифровая платформа для развития логики и мышления</strong> у детей и взрослых.</p>
                <p>Мы создаем образовательные продукты, которые помогают миллионам пользователей учиться через практику.</p>
                <p>Сейчас мы ищем Senior Fullstack Developer, который будет развивать продуктовую платформу на Node.js и React.</p>
                <ul>
                  <li>Проектировать и развивать backend-сервисы на Node.js.</li>
                  <li>Разрабатывать пользовательские интерфейсы на React и TypeScript.</li>
                  <li>Участвовать в архитектурных решениях, ревью кода и улучшении инженерных процессов.</li>
                </ul>
              </div>
            </body>
          </html>
        `);
      }
      if (url === `https://r.jina.ai/${HH_URL}`) {
        return okResponse(`
          Title: Senior Backend Engineer
          URL Source: ${HH_URL}
          Markdown Content:
          # Senior Backend Engineer
          Пример Лабс
          ${LONG_DESCRIPTION}
        `, "text/plain; charset=utf-8");
      }
      if (url === OPENROUTER_URL) {
        return openRouterResponse({
          companyName: "Пример Лабс",
          positionTitle: "Senior Backend Engineer",
          salary: "",
          location: "Удалённо",
          jobDescription: LONG_DESCRIPTION,
          warnings: [],
        });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(HH_URL);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("jina");
    expect(result.companyName).toBe("Пример Лабс");
    expect(result.positionTitle).toBe("Senior Backend Engineer");
    expect(result.warnings).toContain("hh attempt returned an incomplete extraction: missing company name.");
    expect(fetchMock.mock.calls.map(([input]) => String(input))).toEqual([
      HH_URL,
      `https://r.jina.ai/${HH_URL}`,
      OPENROUTER_URL,
    ]);
  });
  it("reads a Telegram thread link from the message embed instead of the page shell", async () => {
    const url = "https://t.me/cyprusithr/46685/112345";
    const message = [
      "#vacancy",
      "",
      "<b>Looking for:</b>Full Stack Engineer (Python/TypeScript)",
      "<b>Tech stack:</b> Python, TypeScript, Cloud, DevOps",
      "<b>Level:</b> Senior",
      "<b>English level:</b> Fluent",
      "<b>Workload:</b> Full time",
      "",
      "<b>Description:</b> The role involves building and operating a production-grade B2B SaaS platform, with a Python backend and TypeScript frontend. Responsibilities include owning cloud infrastructure and DevOps processes.",
    ].join("<br/>");
    const fetchMock = vi.fn(async (input: unknown) => {
      expect(String(input)).toBe("https://t.me/cyprusithr/112345?embed=1");
      return okResponse(`<div class="tgme_widget_message_text js-message_text" dir="auto">${message}</div>`);
    });
    vi.stubGlobal("fetch", fetchMock);

    expect(parseTelegramMessageTarget(url)).toEqual({ username: "cyprusithr", messageId: "112345" });
    expect(detectSpecificSource(url)).toBe("telegram");

    const result = await parseJob(url);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("telegram");
    expect(result.url).toBe(url);
    expect(result.companyName).toBe("");
    expect(result.positionTitle).toBe("Full Stack Engineer (Python/TypeScript)");
    expect(result.jobDescription).toContain("production-grade B2B SaaS platform");
    expect(result.jobDescription).not.toContain("Download");
    expect(result.warnings).toContain("Company name was not found.");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps a labeled company from a Telegram preview URL", async () => {
    const url = "https://t.me/s/cyprusithr/112345?embed=1";
    const message = [
      "#vacancy",
      "<b>Company:</b> Northwind",
      "<b>Looking for:</b> Backend Engineer",
      "<b>Location:</b> Limassol / Remote",
      "<b>Salary:</b> €70,000-€90,000",
      "<b>Description:</b> Build and operate customer-facing services with Python, PostgreSQL, and AWS. You will own production incidents, reviews, and deployment.",
    ].join("<br/>");
    vi.stubGlobal("fetch", vi.fn(async () => okResponse(
      `<div class="tgme_widget_message_text">${message}</div>`,
    )));

    const result = await parseJob(url);

    expect(result.ok).toBe(true);
    expect(result.source).toBe("telegram");
    expect(result.companyName).toBe("Northwind");
    expect(result.positionTitle).toBe("Backend Engineer");
    expect(result.location).toBe("Limassol / Remote");
    expect(result.salary).toBe("€70,000-€90,000");
    expect(result.warnings).not.toContain("Company name was not found.");
  });

  describe("LinkedIn posts", () => {
    const SHARE_URL = "https://www.linkedin.com/posts/jane-doe-1a2b3c_hiring-remotejobs-share-7532031614256836609-R-YJ/"
      + "?highlightedUpdateUrn=urn%3Ali%3Aactivity%3A7532710644505284608&utm_source=share&rcm=ACoAAA";
    const SHARE_FEED_URL = "https://www.linkedin.com/feed/update/urn:li:share:7532031614256836609";
    const POST_TEXT = [
      "🚀 Hiring | Senior Angular Developer",
      "",
      "📍 Work Mode: 100% Remote",
      "💼 Engagement: Contract",
      "",
      "Must-have skills:",
      "• Angular & TypeScript",
      "• RxJS and Nx monorepos",
      "",
      "You will build and maintain large frontend applications, review code and help the team upgrade framework versions.",
      "",
      "#AngularDeveloper #RemoteJobs",
    ].join("\n");

    function postPage(body: string, comments: string[] = []): string {
      const posting = {
        "@context": "http://schema.org",
        "@type": "SocialMediaPosting",
        headline: body.split("\n")[0],
        articleBody: body,
        comment: comments.map((text) => ({ "@type": "Comment", text })),
        author: { "@type": "Person", name: "Jane Doe" },
      };
      return `<html><head><script type="application/ld+json">${JSON.stringify(posting)}</script></head>`
        + `<body><p data-test-id="main-feed-activity-card__commentary">${body}</p>`
        + comments.map((text) => `<p class="comment">${text}</p>`).join("")
        + "</body></html>";
    }

    it("reads every post URL form and ignores the reshare and tracking parameters", () => {
      const share = { kind: "share", id: "7532031614256836609" };
      expect(parseLinkedInPostTarget(SHARE_URL)).toEqual(share);
      expect(parseLinkedInPostTarget("https://in.linkedin.com/posts/jane_hiring-activity-7532031616962138112-qmIX"))
        .toEqual({ kind: "activity", id: "7532031616962138112" });
      expect(parseLinkedInPostTarget("https://www.linkedin.com/posts/acme_jobs-ugcPost-7401234567890123456-AbCd"))
        .toEqual({ kind: "ugcPost", id: "7401234567890123456" });
      expect(parseLinkedInPostTarget(`${SHARE_FEED_URL}/`)).toEqual(share);
      expect(parseLinkedInPostTarget("https://www.linkedin.com/feed/update/urn%3Ali%3Ashare%3A7532031614256836609/"))
        .toEqual(share);
      expect(parseLinkedInPostTarget("https://www.linkedin.com/embed/feed/update/urn:li:share:7532031614256836609"))
        .toEqual(share);
      expect(parseLinkedInPostTarget(
        `https://www.linkedin.com/signup/cold-join?session_redirect=${encodeURIComponent(SHARE_FEED_URL)}`,
      )).toEqual(share);

      expect(parseLinkedInPostTarget("https://www.linkedin.com/in/jane-doe-1a2b3c/")).toBeNull();
      expect(parseLinkedInPostTarget("https://www.linkedin.com/jobs/view/4402429247/")).toBeNull();
      expect(parseLinkedInPostTarget("https://example.com/posts/hiring-share-7532031614256836609-R-YJ")).toBeNull();

      expect(normalizeJobUrl(SHARE_URL)).toBe(SHARE_FEED_URL);
      expect(detectSpecificSource(SHARE_URL)).toBe("linkedin_post");
      expect(detectSpecificSource("https://www.linkedin.com/jobs/view/4402429247/")).toBe("linkedin");
    });

    it("parses the post text, not its comments, and keeps it when the post names no company", async () => {
      initializeJobParser({ openRouterApiKey: "test-openrouter-key" });
      const fetchMock = vi.fn(async (input: unknown, init?: RequestInit) => {
        const url = String(input);
        if (url === SHARE_FEED_URL) {
          return okResponse(postPage(POST_TEXT, ["Interested", "My current salary is 25 LPA"]));
        }
        if (url === OPENROUTER_URL) {
          const body = JSON.parse(init?.body as string) as { messages: Array<{ content: string }> };
          expect(body.messages[1]?.content).toContain("Senior Angular Developer");
          expect(body.messages[1]?.content).not.toContain("25 LPA");
          return openRouterResponse({
            companyName: "",
            positionTitle: "Senior Angular Developer",
            salary: "",
            location: "Remote",
            jobDescription: "Senior Angular Developer, remote.",
            warnings: ["The post does not name the hiring company."],
          });
        }
        return new Response("", { status: 404 });
      });
      vi.stubGlobal("fetch", fetchMock);

      const result = await parseJob(SHARE_URL);

      expect(result.ok).toBe(true);
      expect(result.source).toBe("linkedin_post");
      expect(result.url).toBe(SHARE_FEED_URL);
      expect(result.companyName).toBe("");
      expect(result.positionTitle).toBe("Senior Angular Developer");
      expect(result.location).toBe("Remote");
      expect(result.jobDescription).toBe(POST_TEXT);
      expect(result.warnings).toContain("Company name was not found.");
      expect(fetchMock.mock.calls.map(([input]) => String(input))).toEqual([SHARE_FEED_URL, OPENROUTER_URL]);
    });

    it("keeps the post text when the job fields cannot be read", async () => {
      vi.stubGlobal("fetch", vi.fn(async () => okResponse(postPage(POST_TEXT))));

      const result = await parseJob(SHARE_URL);

      expect(result.ok).toBe(true);
      expect(result.source).toBe("linkedin_post");
      expect(result.jobDescription).toBe(POST_TEXT);
      expect(result.warnings.some((warning) => warning.startsWith("Job fields could not be read from the LinkedIn post:")))
        .toBe(true);
    });

    it("rejects a LinkedIn URL that is neither a job nor a post", async () => {
      const result = await parseJob("https://www.linkedin.com/in/jane-doe-1a2b3c/");

      expect(result.ok).toBe(false);
      expect(result.errorCode).toBe("LINKEDIN_JOB_ID_NOT_FOUND");
    });
  });

  it("returns an error result for invalid URLs", async () => {
    const result = await parseJob("not a url");

    expect(result.ok).toBe(false);
    expect(result.errorCode).toBe("INVALID_URL");
    expect(result.source).toBe("direct");
    expect(result.companyName).toBe("");
    expect(result.salary).toBe("");
    expect(result.location).toBe("");
  });

  it("returns an OpenRouter configuration error for generic URLs when the API key is missing", async () => {
    const jobUrl = "https://example.com/jobs/frontend-engineer";
    const fetchMock = vi.fn(async (input: unknown) => {
      if (String(input) === `https://r.jina.ai/${jobUrl}`) {
        return okResponse(`${LONG_DESCRIPTION}\nAdditional product details and delivery expectations.`, "text/plain");
      }
      if (String(input) === jobUrl) {
        return okResponse(`<main>${LONG_DESCRIPTION}</main>`);
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await parseJob(jobUrl);

    expect(result.ok).toBe(false);
    expect(result.errorCode).toBe("OPENROUTER_API_KEY_MISSING");
    expect(result.warnings.some((warning) => warning.includes("initializeJobParser"))).toBe(true);
  });
});

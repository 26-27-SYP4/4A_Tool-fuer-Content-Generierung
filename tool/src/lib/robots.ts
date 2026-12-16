export const CRAWLER_USER_AGENT = "SEO-Blog-Werkstatt-Crawler/1.0";
const CRAWLER_TOKEN = "seo-blog-werkstatt-crawler";

type RobotsRule = {
  type: "allow" | "disallow";
  pattern: string;
};

type RobotsGroup = {
  agents: string[];
  rules: RobotsRule[];
  crawlDelayMs: number | null;
};

export type RobotsPolicy = {
  found: boolean;
  crawlDelayMs: number;
  isAllowed: (url: URL) => boolean;
};

const MIN_CRAWL_DELAY_MS = 1000; // Vorgabe: maximal 1 Anfrage pro Sekunde
const MAX_CRAWL_DELAY_MS = 5000; // Schutz vor endlosen Worker-Wartezeiten

function escapeRegex(str: string): string {
  return str.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
}

function matchesPattern(pathWithQuery: string, pattern: string): boolean {
  if (!pattern) return false;
  const endsWithAnchor = pattern.endsWith("$");
  const raw = endsWithAnchor ? pattern.slice(0, -1) : pattern;
  const regexBody = raw
    .split("*")
    .map((segment) => escapeRegex(segment))
    .join(".*");
  const regex = new RegExp(`^${regexBody}${endsWithAnchor ? "$" : ""}`);
  return regex.test(pathWithQuery);
}

export function parseRobotsTxt(content: string): RobotsPolicy {
  const groups: RobotsGroup[] = [];
  let currentGroup: RobotsGroup | null = null;
  let lastDirectiveWasAgent = false;

  const lines = content.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;

    const colonIndex = line.indexOf(":");
    if (colonIndex === -1) continue;

    const field = line.slice(0, colonIndex).trim().toLowerCase();
    const value = line.slice(colonIndex + 1).trim();

    if (field === "user-agent") {
      if (!currentGroup || !lastDirectiveWasAgent) {
        currentGroup = { agents: [], rules: [], crawlDelayMs: null };
        groups.push(currentGroup);
      }
      if (value) {
        currentGroup.agents.push(value.toLowerCase());
      }
      lastDirectiveWasAgent = true;
      continue;
    }

    lastDirectiveWasAgent = false;
    if (!currentGroup) continue;

    if (field === "allow" && value) {
      currentGroup.rules.push({ type: "allow", pattern: value });
    } else if (field === "disallow") {
      // Leeres Disallow bedeutet laut Standard "alles erlaubt"
      if (value) {
        currentGroup.rules.push({ type: "disallow", pattern: value });
      }
    } else if (field === "crawl-delay") {
      const seconds = Number(value);
      if (!Number.isNaN(seconds) && seconds > 0) {
        currentGroup.crawlDelayMs = Math.min(
          Math.max(Math.ceil(seconds * 1000), MIN_CRAWL_DELAY_MS),
          MAX_CRAWL_DELAY_MS
        );
      }
    }
  }

  // Passende Gruppen waehlen: spezifischer User-Agent hat Vorrang vor "*"
  const specificGroups = groups.filter((g) =>
    g.agents.some((agent) => agent !== "*" && CRAWLER_TOKEN.includes(agent))
  );
  const wildcardGroups = groups.filter((g) => g.agents.includes("*"));
  const activeGroups = specificGroups.length > 0 ? specificGroups : wildcardGroups;

  const activeRules = activeGroups.flatMap((g) => g.rules);
  const groupDelay = activeGroups.reduce<number>(
    (acc, g) => Math.max(acc, g.crawlDelayMs ?? 0),
    MIN_CRAWL_DELAY_MS
  );

  return {
    found: true,
    crawlDelayMs: Math.max(MIN_CRAWL_DELAY_MS, groupDelay),
    isAllowed(url: URL): boolean {
      if (activeRules.length === 0) return true;
      const target = `${url.pathname}${url.search}`;

      let bestMatch: RobotsRule | null = null;
      let bestLength = -1;

      for (const rule of activeRules) {
        if (!matchesPattern(target, rule.pattern)) continue;
        const matchLen = rule.pattern.length;
        if (
          matchLen > bestLength ||
          (matchLen === bestLength && rule.type === "allow")
        ) {
          bestMatch = rule;
          bestLength = matchLen;
        }
      }

      if (!bestMatch) return true;
      return bestMatch.type === "allow";
    },
  };
}

/**
 * Laedt und interpretiert die robots.txt der Ziel-Domain.
 * Ist keine robots.txt vorhanden (404 / nicht erreichbar), wird standardmaessig
 * das Crawlen mit mindestens 1 Sekunde Pause erlaubt.
 */
export async function fetchRobotsPolicy(origin: string): Promise<RobotsPolicy> {
  const fallback: RobotsPolicy = {
    found: false,
    crawlDelayMs: MIN_CRAWL_DELAY_MS,
    isAllowed: () => true,
  };

  try {
    const robotsUrl = new URL("/robots.txt", origin).toString();
    const res = await fetch(robotsUrl, {
      headers: {
        "User-Agent": CRAWLER_USER_AGENT,
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      return fallback;
    }

    const text = await res.text();
    return parseRobotsTxt(text);
  } catch {
    return fallback;
  }
}

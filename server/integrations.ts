import { isSafeHttpUrl, redactSecrets } from './security.ts';

export function formatAsiaTashkentNow(): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Tashkent',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());
  } catch {
    return new Date().toISOString();
  }
}

export function getAsiaTashkentTimeHHMM(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Tashkent',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const hour = parts.find((p) => p.type === 'hour')?.value || '00';
  const minute = parts.find((p) => p.type === 'minute')?.value || '00';
  return `${hour}:${minute}`;
}

export function detectAppBaseUrl(headers?: {
  forwardedProto?: string | string[];
  forwardedHost?: string | string[];
  host?: string | string[];
  protocol?: string;
}): { url: string; source: 'APP_BASE_URL' | 'APP_URL' | 'request_headers' | 'localhost_default' } {
  const normalize = (raw: string): string => {
    const trimmed = raw.trim().replace(/\/+$/, '');
    if (!trimmed) return '';
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
      return `${parsed.protocol}//${parsed.host}`;
    } catch {
      return '';
    }
  };

  const explicit = normalize(process.env.APP_BASE_URL || '');
  if (explicit) return { url: explicit, source: 'APP_BASE_URL' };

  const platformUrl = normalize(process.env.APP_URL || '');
  if (platformUrl) return { url: platformUrl, source: 'APP_URL' };

  if (headers) {
    const rawProto = Array.isArray(headers.forwardedProto)
      ? headers.forwardedProto[0]
      : headers.forwardedProto;
    const rawHost = Array.isArray(headers.forwardedHost)
      ? headers.forwardedHost[0]
      : headers.forwardedHost;
    const hostFallback = Array.isArray(headers.host) ? headers.host[0] : headers.host;
    const host = (rawHost || hostFallback || '').split(',')[0].trim();
    const proto = (rawProto || headers.protocol || 'https').split(',')[0].trim();
    if (host && /^[a-zA-Z0-9.:-]+$/.test(host) && (proto === 'https' || proto === 'http')) {
      const detected = normalize(`${proto}://${host}`);
      if (detected) return { url: detected, source: 'request_headers' };
    }
  }

  return {
    url: `http://localhost:${process.env.PORT || '3000'}`,
    source: 'localhost_default',
  };
}

export function isSandboxConfigured(): boolean {
  const url = (process.env.SANDBOX_RUNNER_URL || '').trim();
  return Boolean(url && isSafeHttpUrl(url));
}

export function isCustomJobProviderConfigured(): boolean {
  const url = (process.env.JOB_SEARCH_API_URL || '').trim();
  return Boolean(url && isSafeHttpUrl(url));
}

export function isWithinQuietHours(currentHHMM: string, startHHMM: string, endHHMM: string): boolean {
  const toMin = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  };
  const cur = toMin(currentHHMM);
  const start = toMin(startHHMM);
  const end = toMin(endHHMM);
  if (start === end) return false;
  // Overnight quiet window (e.g., 22:30 -> 07:30)
  if (start > end) {
    return cur >= start || cur < end;
  }
  return cur >= start && cur < end;
}

export interface GithubPortfolioSummary {
  permissionMode: 'read_only';
  profile: {
    login: string;
    name: string | null;
    bio: string | null;
    avatarUrl: string;
    htmlUrl: string;
    publicRepos: number;
    followers: number;
    following: number;
  };
  repos: Array<{
    id: number;
    name: string;
    description: string | null;
    htmlUrl: string;
    language: string | null;
    stargazersCount: number;
    forksCount: number;
    openIssuesCount: number;
    updatedAt: string;
    defaultBranch: string;
  }>;
  events: Array<{
    id: string;
    type: string;
    repoName: string;
    createdAt: string;
    summary: string;
  }>;
  fetchedAt: string;
}

function getGithubHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'AXON-Mentor-AI',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  const token = (process.env.GITHUB_TOKEN || '').trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function fetchGithubPortfolioSummary(username: string): Promise<GithubPortfolioSummary> {
  const cleanUser = username.trim().replace(/[^a-zA-Z0-9-]/g, '');
  if (!cleanUser) throw new Error('Invalid GitHub username.');

  const headers = getGithubHeaders();
  const fetchJson = async <T>(url: string): Promise<T> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(url, { headers, signal: controller.signal });
      if (!res.ok) {
        const msg =
          res.status === 404
            ? `GitHub user '${cleanUser}' not found.`
            : res.status === 403
              ? 'GitHub API rate limit reached. Add a read-only GITHUB_TOKEN in server secrets.'
              : `GitHub API returned HTTP ${res.status}.`;
        throw new Error(msg);
      }
      return (await res.json()) as T;
    } finally {
      clearTimeout(timer);
    }
  };

  const [userRaw, reposRaw, eventsRaw] = await Promise.all([
    fetchJson<{
      login: string;
      name: string | null;
      bio: string | null;
      avatar_url: string;
      html_url: string;
      public_repos: number;
      followers: number;
      following: number;
    }>(`https://api.github.com/users/${encodeURIComponent(cleanUser)}`),
    fetchJson<
      Array<{
        id: number;
        name: string;
        description: string | null;
        html_url: string;
        language: string | null;
        stargazers_count: number;
        forks_count: number;
        open_issues_count: number;
        updated_at: string;
        default_branch: string;
      }>
    >(`https://api.github.com/users/${encodeURIComponent(cleanUser)}/repos?sort=updated&per_page=20`),
    fetchJson<
      Array<{
        id: string;
        type: string;
        repo?: { name?: string };
        created_at: string;
        payload?: { commits?: Array<{ message?: string }>; action?: string };
      }>
    >(`https://api.github.com/users/${encodeURIComponent(cleanUser)}/events/public?per_page=15`),
  ]);

  return {
    permissionMode: 'read_only',
    profile: {
      login: userRaw.login,
      name: userRaw.name,
      bio: userRaw.bio,
      avatarUrl: userRaw.avatar_url,
      htmlUrl: userRaw.html_url,
      publicRepos: userRaw.public_repos,
      followers: userRaw.followers,
      following: userRaw.following,
    },
    repos: reposRaw.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      htmlUrl: r.html_url,
      language: r.language,
      stargazersCount: r.stargazers_count,
      forksCount: r.forks_count,
      openIssuesCount: r.open_issues_count,
      updatedAt: r.updated_at,
      defaultBranch: r.default_branch,
    })),
    events: eventsRaw.map((e) => {
      let summary = e.type;
      if (e.type === 'PushEvent' && e.payload?.commits?.length) {
        summary = `Pushed ${e.payload.commits.length} commit(s): ${e.payload.commits[0].message || ''}`.slice(0, 140);
      } else if (e.payload?.action) {
        summary = `${e.type} (${e.payload.action})`;
      }
      return {
        id: e.id,
        type: e.type,
        repoName: e.repo?.name || 'unknown',
        createdAt: e.created_at,
        summary,
      };
    }),
    fetchedAt: new Date().toISOString(),
  };
}

export interface RealJobVacancy {
  id: string;
  title: string;
  company: string;
  location: string;
  salary: string | null;
  publishedAt: string;
  url: string;
  source: string;
  tags: string[];
}

/**
 * Queries real public remote/global job APIs (Remotive) or an owner-configured JOB_SEARCH_API_URL.
 * Never fabricates or mocks listings.
 */
export async function searchRealJobVacancies(query: string, location: string): Promise<{
  jobs: RealJobVacancy[];
  sourcesChecked: string[];
  note: string;
}> {
  const jobs: RealJobVacancy[] = [];
  const sourcesChecked: string[] = [];

  // Optional custom provider
  const customUrl = (process.env.JOB_SEARCH_API_URL || '').trim();
  if (customUrl && isSafeHttpUrl(customUrl)) {
    sourcesChecked.push('Configured JOB_SEARCH_API_URL');
    try {
      const target = new URL(customUrl);
      if (query) target.searchParams.set('q', query);
      if (location && location !== 'All') target.searchParams.set('location', location);
      const headers: Record<string, string> = {};
      if (process.env.JOB_SEARCH_API_KEY) {
        headers.Authorization = `Bearer ${process.env.JOB_SEARCH_API_KEY}`;
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      let res: Response;
      try {
        res = await fetch(target.toString(), {
          headers,
          redirect: 'manual',
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }
      if (res.ok) {
        const data = (await res.json()) as { jobs?: Array<Record<string, unknown>> };
        if (Array.isArray(data.jobs)) {
          for (const item of data.jobs.slice(0, 15)) {
            if (typeof item.url === 'string' && isSafeHttpUrl(item.url)) {
              jobs.push({
                id: String(item.id || item.url),
                title: String(item.title || 'Developer'),
                company: String(item.company || 'Unknown'),
                location: String(item.location || location),
                salary: item.salary ? String(item.salary) : null,
                publishedAt: String(item.publishedAt || ''),
                url: item.url,
                source: 'Custom Job API',
                tags: Array.isArray(item.tags) ? item.tags.map(String).slice(0, 5) : [],
              });
            }
          }
        }
      }
    } catch {
      // Keep note honest without throwing
    }
  }

  // Real public Remotive Software Dev API (no key required)
  sourcesChecked.push('Remotive Public API');
  try {
    const searchTerm = encodeURIComponent(query || 'dotnet');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch(
        `https://remotive.com/api/remote-jobs?category=software-dev&search=${searchTerm}&limit=12`,
        { signal: controller.signal },
      );
      if (res.ok) {
        const data = (await res.json()) as {
          jobs?: Array<{
            id: number;
            title: string;
            company_name: string;
            candidate_required_location: string;
            salary: string;
            publication_date: string;
            url: string;
            tags: string[];
          }>;
        };
        if (Array.isArray(data.jobs)) {
          for (const j of data.jobs.slice(0, 12)) {
            const locText = j.candidate_required_location || 'Remote';
            if (location === 'Tashkent' && !/uzbek|tashkent|worldwide|anywhere|emea|europe|asia/i.test(locText)) {
              continue;
            }
            if (location === 'Fergana' && !/uzbek|fergana|worldwide|anywhere|emea|asia/i.test(locText)) {
              continue;
            }
            if (isSafeHttpUrl(j.url)) {
              jobs.push({
                id: `remotive-${j.id}`,
                title: j.title,
                company: j.company_name,
                location: locText,
                salary: j.salary ? j.salary : null,
                publishedAt: j.publication_date,
                url: j.url,
                source: 'Remotive',
                tags: Array.isArray(j.tags) ? j.tags.slice(0, 5) : [],
              });
            }
          }
        }
      }
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    return {
      jobs,
      sourcesChecked,
      note: `Public job feed unreachable: ${redactSecrets(err instanceof Error ? err.message : String(err))}`,
    };
  }

  return {
    jobs,
    sourcesChecked,
    note:
      jobs.length > 0
        ? 'Live listings fetched directly from permitted public sources. Tashkent/Fergana local boards can be added via JOB_SEARCH_API_URL.'
        : 'No matching live listings returned right now. Try a broader query (e.g., backend, laravel, php, or .net).',
  };
}

export async function runExternalSandboxIfConfigured(code: string): Promise<string | null> {
  const url = (process.env.SANDBOX_RUNNER_URL || '').trim();
  if (!url || !isSafeHttpUrl(url)) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (process.env.SANDBOX_RUNNER_TOKEN) {
      headers.Authorization = `Bearer ${process.env.SANDBOX_RUNNER_TOKEN}`;
    }
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ language: 'csharp', code }),
      redirect: 'manual',
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { output?: string; error?: string };
    return redactSecrets(String(data.output || data.error || '')).slice(0, 4000) || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

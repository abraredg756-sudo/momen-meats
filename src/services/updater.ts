import { APP_VERSION, GITHUB_REPO } from '../constants/app';
import type { UpdateInfo } from '../types/models';

interface GitHubReleaseAsset {
  name: string;
  browser_download_url: string;
}

interface GitHubReleaseResponse {
  tag_name?: string;
  name?: string;
  body?: string;
  html_url?: string;
  published_at?: string;
  assets?: GitHubReleaseAsset[];
}

function normalizeVersion(v: string): number[] {
  return v
    .replace(/^v/i, '')
    .split(/[^\d]+/)
    .filter(Boolean)
    .map((n) => parseInt(n, 10) || 0);
}

export function isNewerVersion(latest: string, current: string): boolean {
  const a = normalizeVersion(latest);
  const b = normalizeVersion(current);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x > y) return true;
    if (x < y) return false;
  }
  return false;
}

export async function checkForAppUpdate(): Promise<UpdateInfo> {
  const apiUrl = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
  const resp = await fetch(apiUrl, {
    headers: {
      Accept: 'application/vnd.github+json',
    },
    cache: 'no-store',
  });

  if (resp.status === 404) {
    return {
      hasUpdate: false,
      currentVersion: APP_VERSION,
      latestVersion: APP_VERSION,
      releaseNotes: '',
      downloadUrl: '',
      releaseUrl: `https://github.com/${GITHUB_REPO}/releases`,
      publishedAt: null,
    };
  }

  if (!resp.ok) {
    throw new Error(`تعذر التحقق من التحديثات (${resp.status})`);
  }

  const data = (await resp.json()) as GitHubReleaseResponse;
  const rawTag = (data.tag_name || APP_VERSION).replace(/^v/i, '');
  const apkAsset = data.assets?.find((a) => a.name.toLowerCase().endsWith('.apk'));
  const downloadUrl = apkAsset?.browser_download_url || data.html_url || `https://github.com/${GITHUB_REPO}/releases/latest`;

  return {
    hasUpdate: isNewerVersion(rawTag, APP_VERSION),
    currentVersion: APP_VERSION,
    latestVersion: rawTag,
    releaseNotes: data.body?.trim() || 'تحسينات في الأداء وإصلاحات عامة.',
    downloadUrl,
    releaseUrl: data.html_url || `https://github.com/${GITHUB_REPO}/releases/latest`,
    publishedAt: data.published_at || null,
  };
}

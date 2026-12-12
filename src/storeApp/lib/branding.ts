export type PublicStoreProfile = {
  name?: string;
  description?: string;
  logoUrl?: string;
  phone?: string;
  address?: string;
  workingHours?: string;
  instagramUrl?: string;
  telegramUrl?: string;
  whatsappUrl?: string;
  websiteUrl?: string;
  aboutTitle?: string;
  aboutText?: string;
  serviceYears?: string;
};

export type PublicStoreBootstrap = {
  profile?: PublicStoreProfile & { setupComplete?: boolean };
  categories?: Array<{ id: string; name: string; slug: string; image?: string | null; description?: string | null }>;
  featured?: Array<Record<string, unknown>>;
  shipping?: { fee?: number; freeThreshold?: number; eta?: string };
  policies?: {
    privacy?: string;
    terms?: string;
    returns?: string;
    warranty?: string;
    faqs?: Array<{ question: string; answer: string }>;
  };
};

/** Accept only same-origin paths or explicit HTTP(S) URLs for public business images. */
export function safeBrandImageUrl(value?: string | null): string {
  const raw = value?.trim() ?? '';
  if (!raw) return '';
  if (raw.startsWith('/') && !raw.startsWith('//') && !raw.includes('\\')) return raw;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

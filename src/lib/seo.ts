const SITE_ORIGIN = 'https://www.standupindocilegon.id';
const DEFAULT_IMAGE = 'https://duwmxiacellndyswhipt.supabase.co/storage/v1/object/public/standupindo-media/branding/98d746d8-29ae-41bb-8749-6675d2d83b71.png';

type PageMetadata = {
  path: string;
  title: string;
  description: string;
  image?: string | null;
  siteName?: string;
  openGraphType?: 'website' | 'profile';
  structuredData?: Record<string, unknown>;
  breadcrumbs?: Array<{ name: string; path: string }>;
};

type SeoEventData = {
  path: string;
  title: string;
  description: string;
  image?: string | null;
  date: string;
  time: string;
  venue: string;
  location: string;
  status: 'upcoming' | 'completed' | 'cancelled';
  isAccessibleForFree?: boolean;
  offers?: Array<{ name: string; price: number; inStock: boolean }>;
};

function setMeta(attribute: 'name' | 'property', key: string, value: string) {
  let element = document.querySelector(`meta[${attribute}="${key}"]`) as HTMLMetaElement | null;
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.content = value;
}

function updateSiteWebPageSchema(value: Record<string, unknown> | null): boolean {
  const siteSchema = document.getElementById('site-schema');
  if (!(siteSchema instanceof HTMLScriptElement)) return false;
  const schema = JSON.parse(siteSchema.textContent || '{"@graph":[]}') as {
    '@graph'?: Array<Record<string, unknown>>;
    [key: string]: unknown;
  };
  const graph = Array.isArray(schema['@graph']) ? schema['@graph'] : [];
  schema['@graph'] = [
    ...graph.filter((item) => item['@type'] !== 'WebPage'),
    ...(value ? [value] : []),
  ];
  siteSchema.textContent = JSON.stringify(schema);
  return true;
}

function setJsonLd(id: string, value: Record<string, unknown> | null) {
  if (id === 'seo-webpage-schema' && updateSiteWebPageSchema(value)) {
    document.getElementById(id)?.remove();
    return;
  }
  const existing = document.getElementById(id);
  if (!value) {
    existing?.remove();
    return;
  }
  const script = existing instanceof HTMLScriptElement ? existing : document.createElement('script');
  script.id = id;
  script.type = 'application/ld+json';
  script.textContent = JSON.stringify(value);
  if (!existing) document.head.appendChild(script);
}

function clearDynamicStructuredData() {
  setJsonLd('seo-webpage-schema', null);
  setJsonLd('seo-entity-schema', null);
  setJsonLd('seo-breadcrumb-schema', null);
}

export function createEventStructuredData(event: SeoEventData): Record<string, unknown> {
  const canonicalUrl = new URL(event.path, SITE_ORIGIN).toString();
  const startTime = event.time.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  const startDate = startTime
    ? `${event.date}T${startTime[1].padStart(2, '0')}:${startTime[2]}:${startTime[3] ?? '00'}+07:00`
    : null;
  const eventStatus = {
    upcoming: 'https://schema.org/EventScheduled',
    completed: 'https://schema.org/EventCompleted',
    cancelled: 'https://schema.org/EventCancelled',
  }[event.status];
  const offers = event.offers
    ?.filter((offer) => Number.isFinite(offer.price) && offer.price >= 0)
    .map((offer) => ({
      '@type': 'Offer',
      name: offer.name,
      price: offer.price,
      priceCurrency: 'IDR',
      availability: `https://schema.org/${offer.inStock ? 'InStock' : 'OutOfStock'}`,
      url: canonicalUrl,
    }));

  return {
    '@type': 'Event',
    name: event.title,
    description: event.description,
    ...(startDate ? { startDate } : {}),
    eventStatus,
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    ...(event.isAccessibleForFree !== undefined ? { isAccessibleForFree: event.isAccessibleForFree } : {}),
    ...(event.image ? { image: new URL(event.image, SITE_ORIGIN).toString() } : {}),
    ...(event.venue || event.location
      ? { location: { '@type': 'Place', name: [event.venue, event.location].filter(Boolean).join(', ') } }
      : {}),
    organizer: { '@id': `${SITE_ORIGIN}/#organization` },
    url: canonicalUrl,
    ...(offers?.length ? { offers } : {}),
  };
}

export function seoDescription(value: string | null | undefined, fallback: string): string {
  const plainText = (value ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/!??\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_~`#>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const description = plainText || fallback;
  if (description.length <= 160) return description;
  const shortened = description.slice(0, 157);
  const lastSpace = shortened.lastIndexOf(' ');
  return `${shortened.slice(0, lastSpace > 100 ? lastSpace : 157).trimEnd()}...`;
}

export function setPageMetadata({
  path,
  title,
  description,
  image,
  siteName = 'Standupindo Cilegon',
  openGraphType = 'website',
  structuredData,
  breadcrumbs,
}: PageMetadata) {
  const canonicalPath = path.startsWith('/') ? path : '/';
  const canonicalUrl = new URL(canonicalPath, SITE_ORIGIN).toString();
  const imageUrl = new URL(image || DEFAULT_IMAGE, SITE_ORIGIN).toString();
  document.title = title;
  clearDynamicStructuredData();
  const isTransactionalPage = /\/(?:daftar|tiket)(?:\/|$)/.test(window.location.pathname);
  const includePageData = !isTransactionalPage;
  if (isTransactionalPage) setMeta('name', 'robots', 'noindex, follow');
  else document.querySelector('meta[name="robots"]')?.remove();

  setMeta('name', 'description', description);
  let canonical = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.rel = 'canonical';
    document.head.appendChild(canonical);
  }
  canonical.href = canonicalUrl;

  setMeta('property', 'og:type', openGraphType);
  setMeta('property', 'og:locale', 'id_ID');
  setMeta('property', 'og:site_name', siteName);
  setMeta('property', 'og:title', title);
  setMeta('property', 'og:description', description);
  setMeta('property', 'og:url', canonicalUrl);
  setMeta('property', 'og:image', imageUrl);
  setMeta('property', 'og:image:alt', title);
  setMeta('name', 'twitter:card', 'summary_large_image');
  setMeta('name', 'twitter:title', title);
  setMeta('name', 'twitter:description', description);
  setMeta('name', 'twitter:image', imageUrl);

  const entityId = `${canonicalUrl}#entity`;
  setJsonLd('seo-webpage-schema', {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': `${canonicalUrl}#webpage`,
    url: canonicalUrl,
    name: title,
    description,
    inLanguage: 'id-ID',
    isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
    ...(structuredData && includePageData ? { mainEntity: { '@id': entityId } } : {}),
  });
  if (structuredData && includePageData) {
    setJsonLd('seo-entity-schema', {
      '@context': 'https://schema.org',
      '@id': entityId,
      ...structuredData,
    });
  }
  if (breadcrumbs && breadcrumbs.length > 1 && includePageData) {
    setJsonLd('seo-breadcrumb-schema', {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: breadcrumbs.map((breadcrumb, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: breadcrumb.name,
        item: new URL(breadcrumb.path, SITE_ORIGIN).toString(),
      })),
    });
  }
}

export function setNoIndexMetadata(title: string, description = 'Halaman ini tidak tersedia.') {
  clearPageMetadata();
  document.title = title;
  setMeta('name', 'robots', 'noindex, follow');
  setMeta('name', 'description', description);
}

export function clearPageMetadata() {
  document.querySelector('link[rel="canonical"]')?.remove();
  document.querySelector('meta[name="description"]')?.remove();
  document.querySelector('meta[name="robots"]')?.remove();
  document.querySelector('meta[property="og:type"]')?.remove();
  document.querySelector('meta[property="og:locale"]')?.remove();
  document.querySelector('meta[property="og:site_name"]')?.remove();
  document.querySelector('meta[property="og:title"]')?.remove();
  document.querySelector('meta[property="og:description"]')?.remove();
  document.querySelector('meta[property="og:url"]')?.remove();
  document.querySelector('meta[property="og:image"]')?.remove();
  document.querySelector('meta[property="og:image:alt"]')?.remove();
  document.querySelector('meta[name="twitter:card"]')?.remove();
  document.querySelector('meta[name="twitter:title"]')?.remove();
  document.querySelector('meta[name="twitter:description"]')?.remove();
  document.querySelector('meta[name="twitter:image"]')?.remove();
  clearDynamicStructuredData();
}
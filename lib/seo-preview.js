export const SITE_NAME = 'Standupindo Cilegon';
export const SITE_ORIGIN = 'https://www.standupindocilegon.id';
export const DEFAULT_IMAGE = 'https://duwmxiacellndyswhipt.supabase.co/storage/v1/object/public/standupindo-media/branding/98d746d8-29ae-41bb-8749-6675d2d83b71.png';

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

export function plainText(value, fallback) {
  const text = String(value ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const description = text || fallback;
  return description.length > 300 ? `${description.slice(0, 297).trimEnd()}...` : description;
}

export function safePublicUrl(value, fallback = DEFAULT_IMAGE) {
  if (typeof value !== 'string' || !value.trim()) return fallback;
  try {
    const url = new URL(value, SITE_ORIGIN);
    return url.protocol === 'https:' ? url.toString() : fallback;
  } catch {
    return fallback;
  }
}

function descriptionForMeta(value) {
  if (value.length <= 160) return value;
  const shortened = value.slice(0, 157);
  const lastSpace = shortened.lastIndexOf(' ');
  return `${shortened.slice(0, lastSpace > 100 ? lastSpace : 157).trimEnd()}...`;
}

function siteSchemas() {
  const organizationId = `${SITE_ORIGIN}/#organization`;
  const websiteId = `${SITE_ORIGIN}/#website`;
  return [
    {
      '@type': 'Organization',
      '@id': organizationId,
      name: SITE_NAME,
      url: `${SITE_ORIGIN}/`,
      logo: DEFAULT_IMAGE,
      foundingDate: '2014',
      areaServed: [
        { '@type': 'City', name: 'Cilegon' },
        { '@type': 'AdministrativeArea', name: 'Banten' },
      ],
      sameAs: [
        'https://instagram.com/standupindo_cilegon',
        'https://www.tiktok.com/@standupindo_cilegon',
        'https://www.youtube.com/@standupindocilegon',
      ],
    },
    {
      '@type': 'WebSite',
      '@id': websiteId,
      url: `${SITE_ORIGIN}/`,
      name: SITE_NAME,
      inLanguage: 'id-ID',
      publisher: { '@id': organizationId },
    },
  ];
}

export function sendSeoPreview(response, request, {
  title,
  description,
  canonicalUrl,
  imageUrl,
  imageAlt,
  type = 'website',
  structuredData,
  breadcrumbs,
}) {
  const canonical = safePublicUrl(canonicalUrl, `${SITE_ORIGIN}/`);
  const image = safePublicUrl(imageUrl);
  const pageId = `${canonical}#webpage`;
  const entityId = `${canonical}#entity`;
  const breadcrumbId = `${canonical}#breadcrumb`;
  const graph = [
    ...siteSchemas(),
    {
      '@type': 'WebPage',
      '@id': pageId,
      url: canonical,
      name: title,
      description,
      inLanguage: 'id-ID',
      isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
      primaryImageOfPage: { '@type': 'ImageObject', url: image },
      ...(structuredData ? { mainEntity: { '@id': entityId } } : {}),
      ...(breadcrumbs?.length > 1 ? { breadcrumb: { '@id': breadcrumbId } } : {}),
    },
    ...(structuredData ? [{ ...structuredData, '@id': entityId }] : []),
    ...(breadcrumbs?.length > 1
      ? [{
        '@type': 'BreadcrumbList',
        '@id': breadcrumbId,
        itemListElement: breadcrumbs.map((breadcrumb, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: breadcrumb.name,
          item: safePublicUrl(breadcrumb.path, `${SITE_ORIGIN}/`),
        })),
      }]
      : []),
  ];
  const jsonLd = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph })
    .replace(/</g, '\\u003c');
  const html = `<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(descriptionForMeta(description))}">
    <link rel="canonical" href="${escapeHtml(canonical)}">
    <meta property="og:type" content="${escapeHtml(type)}">
    <meta property="og:locale" content="id_ID">
    <meta property="og:site_name" content="${SITE_NAME}">
    <meta property="og:title" content="${escapeHtml(title)}">
    <meta property="og:description" content="${escapeHtml(description)}">
    <meta property="og:url" content="${escapeHtml(canonical)}">
    <meta property="og:image" content="${escapeHtml(image)}">
    <meta property="og:image:alt" content="${escapeHtml(imageAlt)}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${escapeHtml(title)}">
    <meta name="twitter:description" content="${escapeHtml(description)}">
    <meta name="twitter:image" content="${escapeHtml(image)}">
    <script type="application/ld+json">${jsonLd}</script>
  </head>
  <body>
    <main>
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(description)}</p>
      <img src="${escapeHtml(image)}" alt="${escapeHtml(imageAlt)}">
      <a href="${escapeHtml(canonical)}">Lihat ${escapeHtml(title)}</a>
    </main>
  </body>
</html>`;
  response.setHeader('Content-Type', 'text/html; charset=utf-8');
  response.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
  response.status(200).send(request.method === 'HEAD' ? '' : html);
}

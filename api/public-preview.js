const SITE_NAME = 'Standupindo Cilegon';
const SITE_ORIGIN = 'https://www.standupindocilegon.id';
const DEFAULT_IMAGE = '/assets/images/Logo%20Standupindo%20Cilegon%20Biru.png';

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function plainText(value, fallback) {
  const text = String(value ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const description = text || fallback;
  return description.length > 300 ? `${description.slice(0, 297).trimEnd()}...` : description;
}

function sendText(response, status, message) {
  response.setHeader('Content-Type', 'text/plain; charset=utf-8');
  response.status(status).send(message);
}

export default async function handler(request, response) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.setHeader('Allow', 'GET, HEAD');
    sendText(response, 405, 'Method not allowed.');
    return;
  }

  const typeValue = request.query?.type;
  const slugValue = request.query?.slug;
  const type = Array.isArray(typeValue) ? typeValue[0] : typeValue;
  const slug = Array.isArray(slugValue) ? slugValue[0] : slugValue;
  if ((type !== 'event' && type !== 'open-mic') || typeof slug !== 'string' || !slug) {
    sendText(response, 400, 'Pratinjau halaman tidak valid.');
    return;
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) {
    sendText(response, 503, 'Sumber data pratinjau tidak tersedia.');
    return;
  }

  try {
    const table = type === 'event' ? 'events' : 'open_mics';
    const query = new URLSearchParams({
      select: 'title,slug,poster,venue,location,description,published',
      slug: `eq.${slug}`,
      published: 'eq.true',
      limit: '1',
    });
    const result = await fetch(`${supabaseUrl}/rest/v1/${table}?${query}`, {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        Accept: 'application/json',
      },
    });
    if (!result.ok) throw new Error(`Supabase returned ${result.status}.`);
    const records = await result.json();
    if (!Array.isArray(records)) throw new Error('Supabase returned an invalid preview response.');
    const record = records[0];
    if (!record) {
      sendText(response, 404, 'Halaman tidak ditemukan.');
      return;
    }

    const canonicalUrl = new URL(`/${type === 'event' ? 'event' : 'open-mic'}/${encodeURIComponent(record.slug)}`, SITE_ORIGIN).toString();
    let imageUrl = new URL(DEFAULT_IMAGE, SITE_ORIGIN).toString();
    if (record.poster) {
      try {
        imageUrl = new URL(record.poster, SITE_ORIGIN).toString();
      } catch (error) {
        console.error('Invalid poster URL for social preview.', error);
      }
    }
    const pageLabel = type === 'event' ? 'Event Stand Up Comedy Cilegon' : 'Open Mic Cilegon';
    const title = `${record.title} | ${pageLabel} | ${SITE_NAME}`;
    const location = [record.venue, record.location].filter(Boolean).join(', ');
    const description = plainText(
      record.description,
      `${record.title}${location ? ` di ${location}` : ''}. Informasi resmi dari ${SITE_NAME}.`,
    );
    const html = `<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}">
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="${SITE_NAME}">
    <meta property="og:title" content="${escapeHtml(title)}">
    <meta property="og:description" content="${escapeHtml(description)}">
    <meta property="og:url" content="${escapeHtml(canonicalUrl)}">
    <meta property="og:image" content="${escapeHtml(imageUrl)}">
    <meta property="og:image:alt" content="Poster ${escapeHtml(record.title)}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${escapeHtml(title)}">
    <meta name="twitter:description" content="${escapeHtml(description)}">
    <meta name="twitter:image" content="${escapeHtml(imageUrl)}">
  </head>
  <body><a href="${escapeHtml(canonicalUrl)}">Lihat ${escapeHtml(record.title)}</a></body>
</html>`;

    response.setHeader('Content-Type', 'text/html; charset=utf-8');
    response.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
    response.status(200).send(request.method === 'HEAD' ? '' : html);
  } catch (error) {
    console.error('Failed to generate public page share preview.', error);
    sendText(response, 502, 'Pratinjau halaman sementara tidak tersedia.');
  }
}

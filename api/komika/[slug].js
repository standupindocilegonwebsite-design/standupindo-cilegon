import {
  DEFAULT_IMAGE,
  SITE_NAME,
  SITE_ORIGIN,
  plainText,
  safePublicUrl,
  sendSeoPreview,
} from '../../lib/seo-preview.js';

function sendText(response, status, message, isHeadRequest) {
  response.setHeader('Content-Type', 'text/plain; charset=utf-8');
  response.status(status).send(isHeadRequest ? '' : message);
}

function getExternalUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function formatStageName(value) {
  return value.trim().replace(/(^|[\s-])(\p{L})/gu, (_match, separator, letter) => `${separator}${letter.toLocaleUpperCase('id-ID')}`);
}

export default async function handler(request, response) {
  const isHeadRequest = request.method === 'HEAD';
  if (request.method !== 'GET' && !isHeadRequest) {
    response.setHeader('Allow', 'GET, HEAD');
    sendText(response, 405, 'Method not allowed.', isHeadRequest);
    return;
  }

  const slugValue = request.query?.slug;
  const slug = Array.isArray(slugValue) ? slugValue[0] : slugValue;
  if (typeof slug !== 'string' || !slug) {
    sendText(response, 400, 'Slug Komika tidak valid.', isHeadRequest);
    return;
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) {
    sendText(response, 503, 'Sumber data pratinjau tidak tersedia.', isHeadRequest);
    return;
  }

  try {
    const query = new URLSearchParams({
      select: 'stage_name,photo,photo_card,bio,instagram_url,tiktok_url,youtube_url',
      slug: `eq.${slug}`,
      published: 'eq.true',
      status: 'eq.active',
      limit: '1',
    });
    const result = await fetch(`${supabaseUrl}/rest/v1/komika?${query}`, {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        Accept: 'application/json',
      },
    });
    if (!result.ok) throw new Error(`Supabase returned ${result.status}.`);
    const profiles = await result.json();
    if (!Array.isArray(profiles)) throw new Error('Supabase returned an invalid Komika response.');
    const profile = profiles[0];
    if (!profile) {
      sendText(response, 404, 'Profil Komika tidak ditemukan.', isHeadRequest);
      return;
    }

    const stageName = formatStageName(String(profile.stage_name || 'Komika'));
    const canonicalUrl = new URL(`/komika/${encodeURIComponent(slug)}`, SITE_ORIGIN).toString();
    const description = plainText(profile.bio, `Kenali ${stageName}, komika dari ${SITE_NAME} di Cilegon, Banten.`);
    const profileImage = safePublicUrl(profile.photo_card || profile.photo, null);
    const imageUrl = profileImage || DEFAULT_IMAGE;
    const socialProfiles = [profile.instagram_url, profile.tiktok_url, profile.youtube_url]
      .map(getExternalUrl)
      .filter(Boolean);
    const structuredData = {
      '@type': 'Person',
      name: stageName,
      description,
      ...(profileImage ? { image: profileImage } : {}),
      url: canonicalUrl,
      ...(socialProfiles.length ? { sameAs: socialProfiles } : {}),
    };

    sendSeoPreview(response, request, {
      title: `${stageName} | Komika Cilegon | ${SITE_NAME}`,
      description,
      canonicalUrl,
      imageUrl,
      imageAlt: profileImage ? `Foto ${stageName}` : `Logo ${SITE_NAME}`,
      type: 'profile',
      structuredData,
      breadcrumbs: [
        { name: 'Beranda', path: '/' },
        { name: 'Komika', path: '/komika' },
        { name: stageName, path: canonicalUrl },
      ],
    });
  } catch (error) {
    console.error('Failed to generate Komika share preview.', error);
    sendText(response, 502, 'Pratinjau Komika sementara tidak tersedia.', isHeadRequest);
  }
}

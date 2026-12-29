import { DEFAULT_IMAGE, SITE_NAME, SITE_ORIGIN, plainText, safePublicUrl, sendSeoPreview } from '../lib/seo-preview.js';
const STATIC_PAGES = {
  home: {
    path: '/',
    title: 'Standupindo Cilegon | Komunitas Stand Up Comedy Cilegon',
    description: 'Komunitas stand up comedy di Cilegon, Banten. Temukan jadwal open mic dan event, profil komika, dokumentasi panggung, serta cara bergabung.',
  },
  'open-mic': {
    path: '/open-mic',
    title: 'Open Mic Cilegon | Jadwal dan Pendaftaran | Standupindo Cilegon',
    description: 'Temukan jadwal open mic Cilegon, informasi panggung, lokasi, dan pendaftaran untuk komika yang ingin mencoba materi.',
  },
  event: {
    path: '/event',
    title: 'Event Stand Up Comedy Cilegon | Standupindo Cilegon',
    description: 'Lihat acara stand up comedy dan event komedi di Cilegon, termasuk jadwal, lokasi, informasi pertunjukan, dan tiket yang tersedia.',
  },
  komika: {
    path: '/komika',
    title: 'Komika Cilegon dan Banten | Profil Komika | Standupindo Cilegon',
    description: 'Kenali profil komika lokal Cilegon dan Banten, karya, spesialisasi, serta perjalanan panggung mereka bersama Standupindo Cilegon.',
  },
  more: {
    path: '/more',
    title: 'Informasi Komunitas | Standupindo Cilegon',
    description: 'Informasi tentang Standupindo Cilegon, kegiatan komunitas, kerja sama, kontak, dan cara bergabung.',
  },
  panduan: {
    path: '/panduan',
    title: 'Panduan Open Mic dan Pembelian Tiket | Standupindo Cilegon',
    description: 'Panduan langkah demi langkah untuk mendaftar Open Mic, memesan tiket Event, dan mengakses QR tiket.',
  },
  about: {
    path: '/more/tentang',
    title: 'Tentang Komunitas | Standupindo Cilegon',
    description: 'Kenali Standupindo Cilegon, komunitas stand up comedy yang menjadi ruang belajar, tampil, dan berkarya di Cilegon.',
  },
  partnership: {
    path: '/more/kerja-sama',
    title: 'Kerja Sama dan Kolaborasi | Standupindo Cilegon',
    description: 'Informasi kerja sama untuk event, sponsorship, dan kolaborasi bersama komunitas Standupindo Cilegon.',
  },
  contact: {
    path: '/more/kontak',
    title: 'Kontak Komunitas | Standupindo Cilegon',
    description: 'Hubungi Standupindo Cilegon untuk informasi komunitas, open mic, event, dan peluang kolaborasi.',
  },
  join: {
    path: '/more/gabung',
    title: 'Gabung Komunitas Stand Up Comedy Cilegon | Standupindo Cilegon',
    description: 'Cari tahu cara bergabung dengan komunitas Standupindo Cilegon dan ikut kegiatan komedi serta open mic.',
  },
  terms: {
    path: '/syarat-ketentuan',
    title: 'Syarat dan Ketentuan | Standupindo Cilegon',
    description: 'Syarat dan ketentuan penggunaan layanan dan informasi pada website Standupindo Cilegon.',
  },
  privacy: {
    path: '/kebijakan-privasi',
    title: 'Kebijakan Privasi | Standupindo Cilegon',
    description: 'Kebijakan privasi dan informasi pengelolaan data pada website Standupindo Cilegon.',
  },
};

function sendText(response, status, message, isHeadRequest) {
  response.setHeader('Content-Type', 'text/plain; charset=utf-8');
  response.status(status).send(isHeadRequest ? '' : message);
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value ? null : value;
}

function createEventStructuredData(record, canonicalUrl, description, imageUrl) {
  const event = {
    '@type': 'Event',
    name: record.title,
    description,
    organizer: { '@id': `${SITE_ORIGIN}/#organization` },
    url: canonicalUrl,
    ...(imageUrl ? { image: imageUrl } : {}),
  };
  const date = validDate(record.date);
  const time = typeof record.time === 'string'
    ? record.time.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/)
    : null;
  const validTime = time && Number(time[1]) <= 23 && Number(time[2]) <= 59 && Number(time[3] ?? 0) <= 59;
  if (date && validTime) {
    event.startDate = `${date}T${time[1].padStart(2, '0')}:${time[2]}:${time[3] ?? '00'}+07:00`;
  }
  let status = record.status;
  if (status === 'upcoming' && date) {
    const dateParts = new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone: 'Asia/Jakarta',
    }).formatToParts(new Date()).reduce((parts, part) => {
      if (part.type !== 'literal') parts[part.type] = part.value;
      return parts;
    }, {});
    const today = `${dateParts.year}-${dateParts.month}-${dateParts.day}`;
    status = date >= today ? 'upcoming' : 'completed';
  }
  const eventStatuses = {
    upcoming: 'https://schema.org/EventScheduled',
    completed: 'https://schema.org/EventCompleted',
    cancelled: 'https://schema.org/EventCancelled',
  };
  if (Object.hasOwn(eventStatuses, status)) event.eventStatus = eventStatuses[status];
  if (record.venue || record.location) {
    event.eventAttendanceMode = 'https://schema.org/OfflineEventAttendanceMode';
    event.location = {
      '@type': 'Place',
      name: [record.venue, record.location].filter(Boolean).join(', '),
    };
  }
  return event;
}

export default async function handler(request, response) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.setHeader('Allow', 'GET, HEAD');
    sendText(response, 405, 'Method not allowed.', request.method === 'HEAD');
    return;
  }

  const typeValue = request.query?.type;
  const slugValue = request.query?.slug;
  const type = Array.isArray(typeValue) ? typeValue[0] : typeValue;
  const slug = Array.isArray(slugValue) ? slugValue[0] : slugValue;
  if (type === 'page') {
    const page = typeof slug === 'string' && Object.hasOwn(STATIC_PAGES, slug) ? STATIC_PAGES[slug] : null;
    if (!page) {
      sendText(response, 404, 'Halaman pratinjau tidak ditemukan.', request.method === 'HEAD');
      return;
    }
    sendSeoPreview(response, request, {
      ...page,
      canonicalUrl: new URL(page.path, SITE_ORIGIN).toString(),
      imageUrl: new URL(DEFAULT_IMAGE, SITE_ORIGIN).toString(),
      imageAlt: SITE_NAME,
    });
    return;
  }
  if (type === 'recap') {
    if (typeof slug !== 'string' || !/^\d{4}$/.test(slug) || Number(slug) < 1900) {
      sendText(response, 404, 'Annual Recap tidak ditemukan.', request.method === 'HEAD');
      return;
    }
    const recapSupabaseUrl = process.env.VITE_SUPABASE_URL;
    const recapAnonKey = process.env.VITE_SUPABASE_ANON_KEY;
    if (!recapSupabaseUrl || !recapAnonKey) {
      sendText(response, 503, 'Sumber data pratinjau tidak tersedia.', request.method === 'HEAD');
      return;
    }

    const query = new URLSearchParams({
      select: 'year,closing_narrative,published',
      year: `eq.${Number(slug)}`,
      published: 'eq.true',
      limit: '1',
    });
    try {
      const result = await fetch(`${recapSupabaseUrl}/rest/v1/annual_recaps?${query}`, {
        headers: {
          apikey: recapAnonKey,
          Authorization: `Bearer ${recapAnonKey}`,
          Accept: 'application/json',
        },
      });
      if (!result.ok) throw new Error(`Supabase returned ${result.status}.`);
      const records = await result.json();
      if (!Array.isArray(records)) throw new Error('Supabase returned an invalid recap response.');
      const record = records[0];
      if (!record) {
        sendText(response, 404, 'Annual Recap tidak ditemukan.', request.method === 'HEAD');
        return;
      }

      const year = Number(record.year);
      sendSeoPreview(response, request, {
        title: `Annual Recap ${year} | ${SITE_NAME}`,
        description: plainText(record.closing_narrative, `Lihat kilas balik kegiatan, panggung, dan cerita ${SITE_NAME} pada ${year}.`),
        canonicalUrl: new URL(`/recap/${year}`, SITE_ORIGIN).toString(),
        imageUrl: new URL(DEFAULT_IMAGE, SITE_ORIGIN).toString(),
        imageAlt: `Annual Recap ${year} ${SITE_NAME}`,
        breadcrumbs: [
          { name: 'Beranda', path: '/' },
          { name: `Annual Recap ${year}`, path: `/recap/${year}` },
        ],
      });
    } catch (error) {
      console.error('Failed to load Annual Recap share preview.', error);
      sendText(response, 502, 'Pratinjau Annual Recap sementara tidak tersedia.', request.method === 'HEAD');
    }
    return;
  }

  if ((type !== 'event' && type !== 'event-documentation' && type !== 'open-mic') || typeof slug !== 'string' || !slug) {
    sendText(response, 400, 'Pratinjau halaman tidak valid.', request.method === 'HEAD');
    return;
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) {
    sendText(response, 503, 'Sumber data pratinjau tidak tersedia.', request.method === 'HEAD');
    return;
  }

  try {
    const isEvent = type === 'event' || type === 'event-documentation';
    const isDocumentation = type === 'event-documentation';
    const table = isEvent ? 'events' : 'open_mics';
    const query = new URLSearchParams({
      select: isEvent
        ? 'title,slug,poster,venue,location,description,published,date,time,status,documentation_photos'
        : 'title,slug,poster,venue,location,description,published,date,time,status',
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
      sendText(response, 404, 'Halaman tidak ditemukan.', request.method === 'HEAD');
      return;
    }

    const canonicalPath = isDocumentation
      ? `/event/${encodeURIComponent(record.slug)}/dokumentasi`
      : `/${isEvent ? 'event' : 'open-mic'}/${encodeURIComponent(record.slug)}`;
    const canonicalUrl = new URL(canonicalPath, SITE_ORIGIN).toString();
    const eventImageUrl = safePublicUrl(record.poster, null);
    const imageUrl = eventImageUrl || DEFAULT_IMAGE;
    const pageLabel = isEvent ? 'Event Stand Up Comedy Cilegon' : 'Open Mic Cilegon';
    const title = isDocumentation
      ? `Dokumentasi ${record.title} | ${SITE_NAME}`
      : `${record.title} | ${pageLabel} | ${SITE_NAME}`;
    const location = [record.venue, record.location].filter(Boolean).join(', ');
    const description = plainText(record.description, isDocumentation
      ? `Foto dan dokumentasi panggung ${record.title}${location ? ` di ${location}` : ''} bersama ${SITE_NAME}.`
      : isEvent
        ? `${record.title}${location ? ` di ${location}` : ''}. Lihat jadwal dan informasi acara bersama ${SITE_NAME}.`
        : `${record.title}, panggung open mic${location ? ` di ${location}` : ''}. Lihat jadwal, informasi, dan pendaftaran bersama ${SITE_NAME}.`);
    const breadcrumbs = isDocumentation
      ? [
        { name: 'Beranda', path: '/' },
        { name: 'Event', path: '/event' },
        { name: record.title, path: `/event/${encodeURIComponent(record.slug)}` },
        { name: 'Dokumentasi', path: canonicalPath },
      ]
      : [
        { name: 'Beranda', path: '/' },
        { name: isEvent ? 'Event' : 'Open Mic', path: isEvent ? '/event' : '/open-mic' },
        { name: record.title, path: canonicalPath },
      ];
    sendSeoPreview(response, request, {
      title,
      description,
      canonicalUrl,
      imageUrl,
      imageAlt: `Poster ${record.title}`,
      ...(isDocumentation ? {} : { structuredData: createEventStructuredData(record, canonicalUrl, description, eventImageUrl) }),
      breadcrumbs,
    });
  } catch (error) {
    console.error('Failed to generate public page share preview.', error);
    sendText(response, 502, 'Pratinjau halaman sementara tidak tersedia.', request.method === 'HEAD');
  }
}

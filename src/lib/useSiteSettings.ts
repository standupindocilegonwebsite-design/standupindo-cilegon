import { useCallback, useEffect, useRef, useState } from 'react';
import type { SiteSettings } from './types';
import { supabase } from './supabase';

const FALLBACK_SETTINGS: SiteSettings = {
  id: 1,
  site_name: 'Standupindo Cilegon',
  site_short_name: 'STANDUPINDO CILEGON',
  logo_url: '/assets/images/Logo-Standupindo-Cilegon-Biru.webp',
  brand_primary: '#2563eb',
  brand_hover: '#1d4ed8',
  brand_accent: '#f59e0b',
  whatsapp_admin: '',
  whatsapp_admin_name: '',
  whatsapp_registration: '',
  whatsapp_registration_name: '',
  whatsapp_partnership: '',
  whatsapp_partnership_name: '',
  whatsapp_ticket: '',
  whatsapp_ticket_name: '',
  instagram_url: 'https://instagram.com/standupindocilegon',
  tiktok_url: 'https://tiktok.com/@standupindocilegon',
  youtube_url: 'https://youtube.com/@standupindocilegon',
  address: 'Cilegon, Banten',
  short_description: 'Menjadi ruang bertemunya komika, penikmat komedi, dan insan kreatif untuk berbagi tawa, mengembangkan potensi, serta membangun ekosistem stand up comedy di Cilegon.',
  home_hero_title: 'Komunitas Stand Up Comedy Cilegon',
  home_hero_description: 'Dari Tawa, Jadi Karya. Menjadi ruang bertemunya komika, penikmat komedi, dan insan kreatif untuk berbagi tawa, mengembangkan potensi, serta membangun ekosistem stand up comedy di Cilegon.',
  home_hero_watermark_url: null,
  footer_description: 'Menjadi ruang bertemunya komika, penikmat komedi, dan insan kreatif untuk berbagi tawa, mengembangkan potensi, serta membangun ekosistem stand up comedy di Cilegon.',
  about_story_title: 'Standupindo Cilegon: The Story',
  about_story_tagline: 'Berawal dari tawa, tumbuh menjadi cerita.',
  about_story: `November 2013 menjadi salah satu titik awal perjalanan Standupindo Cilegon. Saat itu, Adam Datau, Luthfi, dan Entus Bewok tampil membawakan stand-up comedy dalam acara Apresiasi Seni di SMPN 5 Cilegon. Sebuah penampilan sederhana yang mungkin tak pernah mereka bayangkan akan membuka jalan bagi sesuatu yang lebih besar.

Usai acara, Adam Datau mengunggah beberapa dokumentasi penampilan mereka ke Facebook. Respons pun berdatangan. Di antara banyaknya tanggapan, seorang pecinta stand-up comedy menawarkan kesempatan bagi mereka untuk tampil di Premiere Cafe.

Tawaran itu membawa mereka ke sebuah panggung baru. Malam itu, mereka kembali tampil, sekaligus berkenalan dengan teman-teman dari Standupindo BSC (Banten Serang Cilegon), komunitas yang dalam perjalanannya kemudian berganti nama menjadi Standupindo Serang.

Pertemuan tersebut menjadi bagian penting dari perjalanan mereka. Sebab, terkadang, sebuah perkenalan sederhana bisa membuka jalan menuju sesuatu yang sebelumnya tak pernah terpikirkan.

Sekitar seminggu setelah penampilan itu, Adam Datau dihubungi oleh Ray Koto. Keduanya kemudian bertemu di Premiere Cafe. Dari pertemuan tersebut, muncul sebuah gagasan untuk membangun komunitas stand-up comedy di Kota Cilegon.

Gagasan itu tidak berhenti sebagai percakapan di sebuah kafe. Open mic mulai digelar, promosi terus dilakukan, dan perlahan ruang bagi para pecinta stand-up comedy di Cilegon mulai terbentuk.

Hingga akhirnya, pada Januari 2014, Standupindo Cilegon muncul ke permukaan dan secara resmi menandai terbentuknya komunitas ini.

Waktu terus berjalan. Orang-orang datang dan pergi, pengalaman bertambah, dan banyak hal berubah. Namun, semangat yang mengawali perjalanan ini tetap menjadi bagian penting dari identitas Standupindo Cilegon.`,
  affiliation_name: 'Standupindo',
  affiliation_website: 'https://standupindo.id/',
  affiliation_logo_url: '/assets/images/image.png',
  public_komika_sort_order: 'alphabetical',
  home_open_mic_ranking_enabled: true,
  merch_banner_image_url: null,
  merch_banner_title: '',
  merch_banner_description: '',
  merch_shop_url: '',
  merch_banner_enabled: false,
};

const SETTINGS_CACHE_KEY = 'standupindo-site-settings-v1';
const SETTINGS_CACHE_TTL_MS = 5 * 60 * 1000;
const HOME_HERO_PRELOAD_ID = 'home-hero-image-preload';

interface SettingsCacheEntry {
  settings: SiteSettings;
  fetchedAt: number;
}

function preloadHomeHeroImage(settings: SiteSettings) {
  if (typeof window === 'undefined' || window.location.pathname !== '/') return;

  const source = settings.home_hero_watermark_url?.trim() || settings.logo_url?.trim();
  if (!source) return;

  let imageUrl: URL;
  try {
    imageUrl = new URL(source, window.location.origin);
  } catch {
    return;
  }
  if (imageUrl.protocol !== 'https:' && imageUrl.origin !== window.location.origin) return;

  const existingLink = document.querySelector<HTMLLinkElement>(`link#${HOME_HERO_PRELOAD_ID}`);
  if (existingLink?.href === imageUrl.href) return;

  const link = existingLink ?? document.createElement('link');
  link.id = HOME_HERO_PRELOAD_ID;
  link.rel = 'preload';
  link.as = 'image';
  link.href = imageUrl.href;
  link.setAttribute('fetchpriority', 'high');
  if (!existingLink) document.head.append(link);
}

function readSettingsCache(): SettingsCacheEntry | null {
  if (typeof window === 'undefined') return null;
  try {
    const stored = window.sessionStorage.getItem(SETTINGS_CACHE_KEY);
    if (!stored) return null;
    const entry = JSON.parse(stored) as Partial<SettingsCacheEntry>;
    if (
      typeof entry.fetchedAt !== 'number'
      || !Number.isFinite(entry.fetchedAt)
      || !entry.settings
      || typeof entry.settings !== 'object'
    ) return null;
    return {
      settings: { ...FALLBACK_SETTINGS, ...entry.settings },
      fetchedAt: entry.fetchedAt,
    };
  } catch (error) {
    console.warn('Cache pengaturan website tidak dapat dibaca.', error);
    return null;
  }
}

let settingsCache = readSettingsCache();
if (settingsCache) preloadHomeHeroImage(settingsCache.settings);
let settingsRequest: Promise<SiteSettings | null> | null = null;
const settingsListeners = new Set<(settings: SiteSettings) => void>();

function publishSettings(settings: SiteSettings) {
  preloadHomeHeroImage(settings);
  settingsListeners.forEach((listener) => listener(settings));
}

async function loadSettings(forceRefresh = false): Promise<SiteSettings | null> {
  const cacheAge = settingsCache ? Date.now() - settingsCache.fetchedAt : Number.POSITIVE_INFINITY;
  if (!forceRefresh && settingsCache && cacheAge >= 0 && cacheAge < SETTINGS_CACHE_TTL_MS) {
    return settingsCache.settings;
  }
  if (settingsRequest) return settingsRequest;

  settingsRequest = (async () => {
    const { data, error } = await supabase.from('site_settings').select('*').eq('id', 1).maybeSingle();
    if (error) {
      console.error('Gagal memuat pengaturan website.', error);
      return settingsCache?.settings ?? null;
    }
    if (!data) return settingsCache?.settings ?? null;

    const settings = { ...FALLBACK_SETTINGS, ...(data as Partial<SiteSettings>) };
    settingsCache = { settings, fetchedAt: Date.now() };
    publishSettings(settings);
    try {
      window.sessionStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(settingsCache));
    } catch (cacheError) {
      console.warn('Cache pengaturan website tidak dapat disimpan.', cacheError);
    }
    return settings;
  })().finally(() => {
    settingsRequest = null;
  });

  return settingsRequest;
}

export function useSiteSettings() {
  const [settings, setSettings] = useState<SiteSettings>(() => settingsCache?.settings ?? FALLBACK_SETTINGS);
  const [loading, setLoading] = useState(() => !settingsCache);
  const mounted = useRef(false);

  useEffect(() => {
    let active = true;
    mounted.current = true;
    const updateSettings = (value: SiteSettings) => {
      if (!active) return;
      preloadHomeHeroImage(value);
      setSettings(value);
      setLoading(false);
    };
    settingsListeners.add(updateSettings);
    if (settingsCache) updateSettings(settingsCache.settings);

    void loadSettings().then((value) => {
      if (!active) return;
      if (value) setSettings(value);
      setLoading(false);
    });

    return () => {
      active = false;
      mounted.current = false;
      settingsListeners.delete(updateSettings);
    };
  }, []);

  const refreshSettings = useCallback(async () => {
    const value = await loadSettings(true);
    if (mounted.current) {
      if (value) setSettings(value);
      setLoading(false);
    }
  }, []);

  return { settings, loading, refreshSettings };
}

export type OpenMicStatus = 'upcoming' | 'completed' | 'cancelled';
export type RegistrationStatus = 'pending' | 'confirmed' | 'rejected' | 'cancelled';
export type AttendanceStatus = 'unmarked' | 'attended' | 'absent';
export type EventStatus = 'upcoming' | 'completed' | 'cancelled';
export type KomikaStatus = 'active' | 'archived';
export type ApplicationStatus = 'pending' | 'approved' | 'rejected';

export interface OpenMic {
  id: string;
  title: string;
  slug: string;
  poster: string | null;
  date: string;
  time: string;
  venue: string;
  location: string;
  maps_url: string | null;
  description: string | null;
  capacity: number;
  status: OpenMicStatus;
  registration_status: 'open' | 'closed';
  published: boolean;
  created_at: string;
  updated_at: string;
}

export interface OpenMicRegistration {
  id: string;
  registration_id: string;
  open_mic_id: string;
  komika_id: string | null;
  full_name: string;
  stage_name: string;
  community: string | null;
  instagram: string | null;
  whatsapp: string | null;
  notes: string | null;
  status: RegistrationStatus;
  attendance_status: AttendanceStatus;
  created_at: string;
  updated_at: string;
}

export interface OpenMicHost {
  id: string;
  open_mic_id: string;
  komika_id: string;
  stage_name: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface EventItem {
  id: string;
  title: string;
  slug: string;
  poster: string | null;
  date: string;
  time: string;
  venue: string;
  location: string;
  maps_url: string | null;
  description: string | null;
  event_rules?: string | null;
  documentation_photos: string[];
  status: EventStatus;
  registration_status: 'open' | 'closed';
  published: boolean;
  whatsapp_number: string;
  whatsapp_message: string | null;
  ticket_sales_mode: 'free' | 'paid';
  ticket_payment_mode: 'manual' | 'midtrans' | 'both';
  ticket_price: number;
  created_at: string;
  updated_at: string;
}

export interface CcsSchedule {
  id: string;
  title: string;
  event_date: string;
  date_override: boolean;
  start_time: string | null;
  venue: string | null;
  maps_url: string | null;
  poster_url: string | null;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export interface Partner {
  id: string;
  name: string;
  logo_url: string | null;
  website_url: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  internal_pic_komika_id?: string | null;
  internal_pic_name?: string | null;
  notes: string | null;
  category: 'sponsor' | 'support' | 'media_partner';
  is_published: boolean;
  is_active: boolean;
  show_on_home: boolean;
  show_on_partnership_page: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export type PartnerCategory = Partner['category'];

export interface PublicPartnerLogo {
  id: string;
  name: string;
  logo_url: string | null;
  category: PartnerCategory;
  sort_order: number;
}

export interface PublicEventPartner extends PublicPartnerLogo {
  event_partnership_id: string;
  event_id: string;
  role: PartnerCategory;
  created_at: string;
}

export interface EventPartnership {
  id: string;
  event_id: string;
  partner_id: string;
  role: 'sponsor' | 'support' | 'media_partner';
  notes: string | null;
  pic_name: string | null;
  pic_phone: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface EventTicket {
  id: string;
  event_id: string;
  name: string;
  price: number;
  original_price: number | null;
  qr_per_purchase: number;
  available_public: boolean;
  available_ots: boolean;
  ots_price: number | null;
  available_community: boolean;
  community_price: number | null;
  public_sale_starts_at?: string | null;
  public_sale_override?: 'auto' | 'open' | 'closed';
  quota?: number | null;
  description: string | null;
  ticket_url: string | null;
  status: 'active' | 'inactive';
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export type TicketOrderStatus = 'Draft Pembayaran' | 'Menunggu Pembayaran' | 'Menunggu Verifikasi' | 'Sudah Bayar' | 'Lunas' | 'Terverifikasi' | 'Ditolak' | 'Expired' | 'Selesai' | 'Dibatalkan';

export interface TicketOrder {
  id: string;
  order_number: string | null;
  event_id: string;
  ticket_id: string | null;
  full_name: string;
  email: string | null;
  whatsapp: string;
  ticket_category: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  ticket_subtotal?: number;
  discount_amount?: number;
  additional_fee_amount?: number;
  voucher_code_snapshot?: string | null;
  price_breakdown?: Record<string, unknown> | null;
  notes: string | null;
  status: TicketOrderStatus;
  expires_at?: string | null;
  payment_amount?: number | null;
  payment_proof_path?: string | null;
  payment_submitted_at?: string | null;
  payment_method_id?: string | null;
  payment_method_snapshot?: Record<string, unknown> | null;
  payment_channel?: 'manual' | 'midtrans' | null;
  payment_mode_snapshot?: 'manual' | 'midtrans' | 'both' | null;
  payment_verified_at?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  review_note?: string | null;
  access_code_id?: string | null;
  order_type?: 'paid' | 'free_pass' | 'public_access';
  sale_channel?: 'online' | 'ots' | 'community' | 'free_pass';
  free_pass_reason?: string | null;
  issued_by?: string | null;
  ots_payment_method?: 'cash' | 'qris' | 'bank_transfer' | null;
  ots_payment_source?: 'website' | 'other' | null;
  ots_payment_method_id?: string | null;
  ots_payment_snapshot?: Record<string, unknown> | null;
  ots_payment_status?: 'pending' | 'confirmed' | null;
  ots_payment_confirmed_at?: string | null;
  ots_payment_confirmed_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface TicketPaymentMethod {
  id: string;
  event_id: string;
  recipient_name: string;
  qris_recipient_name?: string | null;
  bank_name: string | null;
  account_number: string | null;
  qris_storage_path: string | null;
  note: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AdminEventScope {
  id: string;
  user_id: string;
  role: 'admin_ticket' | 'admin_qr';
  event_id: string | null;
  scope_all: boolean;
  granted_by: string | null;
  created_at: string;
}

export interface CommunityApplication {
  id: string;
  full_name: string;
  whatsapp: string;
  instagram: string | null;
  city: string | null;
  interests: string[];
  notes: string | null;
  status: ApplicationStatus;
  created_at: string;
  updated_at: string;
}

export interface EventParticipant {
  id: string;
  event_id: string;
  registration_id: string;
  full_name: string;
  stage_name: string | null;
  community: string | null;
  whatsapp: string;
  instagram: string | null;
  notes: string | null;
  status: ApplicationStatus;
  created_at: string;
  updated_at: string;
}

export type EventLineupRole = 'lineup' | 'opener' | 'guest_star' | 'mc_host' | 'judge' | 'special_show' | 'other';

export interface EventLineupEntry {
  id: string;
  event_id: string;
  komika_id: string | null;
  performer_name: string;
  role_category: EventLineupRole;
  role_title: string | null;
  photo_url: string | null;
  external_url: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
  komika?: Pick<Komika, 'stage_name' | 'slug' | 'photo' | 'photo_card' | 'instagram_url'> | Pick<Komika, 'stage_name' | 'slug' | 'photo' | 'photo_card' | 'instagram_url'>[] | null;
}

export type MemberStageRole = 'Special Show' | 'Guest Star' | 'Lineup / Penampil' | 'Juri' | 'Opener' | 'MC / Host' | 'Lainnya' | 'Penampil Utama' | 'Solo Show';

export interface MemberStageExperience {
  id: string;
  komika_id: string;
  event_date: string;
  event_name: string;
  event_type: string | null;
  role: MemberStageRole;
  custom_role: string | null;
  organizer: string | null;
  city: string;
  external_url: string | null;
  is_internal?: boolean;
  created_at: string;
  updated_at: string;
}

export interface Komika {
  id: string;
  user_id?: string | null;
  full_name: string;
  whatsapp: string | null;
  stage_name: string;
  slug: string;
  photo: string | null;
  photo_card?: string | null;
  bio: string | null;
  karya_url: string | null;
  instagram_url: string | null;
  tiktok_url: string | null;
  youtube_url: string | null;
  specialties: string[];
  joined_at: string | null;
  featured_order: number | null;
  status: KomikaStatus;
  published: boolean;
  created_at: string;
  updated_at: string;
}

export type MemberOpenMicHistoryStatus = 'pending' | 'approved' | 'rejected';

export interface MemberOpenMicHistorySubmission {
  id: string;
  user_id: string;
  komika_id: string;
  activity_type?: 'performance' | 'mc_internal' | 'mc_external';
  internal_open_mic_id?: string | null;
  title: string;
  organizer_name: string;
  event_date: string;
  event_time?: string | null;
  venue: string;
  city: string | null;
  notes: string | null;
  proof_url: string | null;
  status: MemberOpenMicHistoryStatus;
  admin_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Material {
  id: string;
  user_id: string;
  title: string;
  theme: string;
  premis: string | null;
  estimated_duration: number | null;
  content: string;
  previous_content: string | null;
  previous_updated_at: string | null;
  rating: number | null;
  personal_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface MaterialNode {
  id: string;
  material_id: string;
  parent_id: string | null;
  type: string;
  title: string;
  content: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface MaterialSetlist {
  id: string;
  user_id: string;
  name: string;
  created_at: string;
  updated_at: string;
}

export interface MaterialSetlistItem {
  id: string;
  setlist_id: string;
  material_id: string;
  sort_order: number;
  created_at: string;
  material?: Material;
}

export type EvaluationStatus = 'draft' | 'submitted';

export interface EvaluatorAssignment {
  id: string;
  open_mic_id: string | null;
  evaluator_user_id: string;
  assigned_by: string | null;
  status: 'active' | 'inactive';
  created_at: string;
  updated_at: string;
}

export interface Evaluation {
  id: string;
  open_mic_id: string;
  evaluator_user_id: string;
  performer_registration_id: string;
  performer_komika_id: string | null;
  material_score: number | null;
  punchline_score: number | null;
  delivery_score: number | null;
  timing_score: number | null;
  stage_presence_score: number | null;
  crowd_interaction_score: number | null;
  strengths: string | null;
  improvements: string | null;
  notes: string | null;
  status: EvaluationStatus;
  created_at: string;
  updated_at: string;
}

export interface EvaluationSeason {
  key: string;
  label: string;
  periodLabel: string;
  year: number;
  season: 1 | 2;
}

export interface SiteSettings {
  id: number;
  site_name: string;
  site_short_name: string;
  logo_url: string | null;
  brand_primary: string;
  brand_hover: string;
  brand_accent: string;
  whatsapp_admin: string;
  whatsapp_admin_name?: string | null;
  whatsapp_registration?: string | null;
  whatsapp_registration_name?: string | null;
  whatsapp_partnership?: string | null;
  whatsapp_partnership_name?: string | null;
  whatsapp_ticket?: string | null;
  whatsapp_ticket_name?: string | null;
  instagram_url: string;
  tiktok_url: string;
  youtube_url: string;
  address: string;
  short_description: string;
  home_hero_title?: string | null;
  home_hero_description?: string | null;
  home_hero_watermark_url?: string | null;
  footer_description?: string | null;
  about_story_title?: string | null;
  about_story_tagline?: string | null;
  about_story?: string | null;
  affiliation_name?: string | null;
  affiliation_website?: string | null;
  affiliation_logo_url?: string | null;
  public_komika_sort_order: 'alphabetical' | 'random';
  home_open_mic_ranking_enabled?: boolean;
  merch_banner_image_url?: string | null;
  merch_banner_title?: string;
  merch_banner_description?: string;
  merch_shop_url?: string;
  merch_banner_enabled?: boolean;
}

export const LOGO_URL = '/assets/images/Logo-Standupindo-Cilegon-Biru.webp';

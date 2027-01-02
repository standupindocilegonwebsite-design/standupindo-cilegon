import { supabase } from '@/lib/supabase';

export interface PublicTicketOffering {
  id: string;
  name: string;
  description: string | null;
  price: number;
  original_price: number | null;
  quota: number | null;
  ticket_url: string | null;
  available_public: boolean;
  available_ots: boolean;
  ots_price: number | null;
  public_sale_starts_at: string | null;
  public_sale_override: 'auto' | 'open' | 'closed';
  sort_order: number;
  sold_out: boolean;
  temporarily_unavailable: boolean;
  sold_tickets: number;
  reserved_tickets: number;
  remaining_tickets: number | null;
  available_to_purchase: number | null;
}

interface PublicTicketAvailabilityResponse {
  error?: string;
  tickets: unknown[];
}

function isNullableNumber(value: unknown): value is number | null {
  return value === null || typeof value === 'number';
}

function isPublicTicketOffering(value: unknown): value is PublicTicketOffering {
  if (!value || typeof value !== 'object') return false;
  const ticket = value as Record<string, unknown>;
  return typeof ticket.id === 'string'
    && typeof ticket.name === 'string'
    && (typeof ticket.description === 'string' || ticket.description === null)
    && typeof ticket.price === 'number'
    && isNullableNumber(ticket.original_price)
    && isNullableNumber(ticket.quota)
    && (typeof ticket.ticket_url === 'string' || ticket.ticket_url === null)
    && typeof ticket.available_public === 'boolean'
    && typeof ticket.available_ots === 'boolean'
    && isNullableNumber(ticket.ots_price)
    && (typeof ticket.public_sale_starts_at === 'string' || ticket.public_sale_starts_at === null)
    && (ticket.public_sale_override === 'auto' || ticket.public_sale_override === 'open' || ticket.public_sale_override === 'closed')
    && typeof ticket.sort_order === 'number'
    && typeof ticket.sold_out === 'boolean'
    && typeof ticket.temporarily_unavailable === 'boolean'
    && typeof ticket.sold_tickets === 'number'
    && typeof ticket.reserved_tickets === 'number'
    && isNullableNumber(ticket.remaining_tickets)
    && isNullableNumber(ticket.available_to_purchase);
}

export type PublicTicketSaleState = 'open' | 'scheduled' | 'closed';

export function getPublicTicketSaleState(
  ticket: {
    available_public: boolean;
    public_sale_starts_at?: string | null;
    public_sale_override?: 'auto' | 'open' | 'closed';
  },
  now = Date.now(),
): PublicTicketSaleState {
  if (!ticket.available_public || ticket.public_sale_override === 'closed') return 'closed';
  if (ticket.public_sale_override === 'open' || !ticket.public_sale_starts_at) return 'open';
  const startsAt = Date.parse(ticket.public_sale_starts_at);
  return Number.isFinite(startsAt) && startsAt <= now ? 'open' : 'scheduled';
}

export function isPublicTicketSaleOpen(
  ticket: { available_public: boolean; public_sale_starts_at?: string | null; public_sale_override?: 'auto' | 'open' | 'closed' },
  now = Date.now(),
): boolean {
  return getPublicTicketSaleState(ticket, now) === 'open';
}

export async function fetchPublicTicketOfferings(eventId: string): Promise<PublicTicketOffering[]> {
  const { data, error } = await supabase.functions.invoke<PublicTicketAvailabilityResponse>('ticketing-public', {
    body: { action: 'ticket-availability', event_id: eventId },
  });
  if (error) throw new Error(error.message);
  if (!data || data.error || !Array.isArray(data.tickets)) {
    throw new Error(data?.error ?? 'Ketersediaan tiket gagal diperiksa. Coba segarkan halaman.');
  }
  if (!data.tickets.every(isPublicTicketOffering)) {
    throw new Error('Informasi penjualan tiket belum kompatibel dengan server. Fungsi ticketing-public perlu diperbarui.');
  }
  return data.tickets;
}

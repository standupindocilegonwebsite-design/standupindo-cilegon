import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Save, Search, Trash2, X } from 'lucide-react';
import { useAppDialog } from '@/components/ui/AppDialogProvider';
import type { Komika, OpenMic, OpenMicHost } from '@/lib/types';
import { supabase } from '@/lib/supabase';

type Props = {
  openMic: OpenMic;
  komika: Komika[];
};

type HostWithProfile = OpenMicHost & {
  komika?: Pick<Komika, 'stage_name' | 'slug' | 'status' | 'published'> | null;
};

type MemberProfileOption = Pick<Komika, 'id' | 'full_name' | 'stage_name'>;

function MemberProfileSelect({
  id,
  members,
  value,
  onChange,
  label,
  placeholder,
  className = '',
}: {
  id: string;
  members: MemberProfileOption[];
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder: string;
  className?: string;
}) {
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const selectedMember = members.find((member) => member.id === value);
  const filteredMembers = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('id-ID');
    return members.filter((member) => (
      !normalizedQuery
      || `${member.full_name} ${member.stage_name}`.toLocaleLowerCase('id-ID').includes(normalizedQuery)
    ));
  }, [members, query]);

  function choose(memberId: string) {
    onChange(memberId);
    setQuery('');
    setFocused(false);
  }

  return (
    <div className={`relative min-w-0 ${className}`}>
      <label className="label-field" htmlFor={id}>{label}</label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input
          id={id}
          value={query}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 150)}
          onChange={(event) => {
            setQuery(event.target.value);
            onChange('');
          }}
          className="input-field pl-10"
          placeholder={placeholder}
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={focused}
        />
      </div>
      {focused && (
        <div className="absolute left-0 right-0 top-full z-10 mt-1 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
          {filteredMembers.length ? filteredMembers.map((member) => (
              <button
                key={member.id}
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(member.id)}
                className="flex min-h-12 w-full flex-col items-start justify-center rounded-lg px-3 py-2.5 text-left transition hover:bg-blue-50"
              >
                <span className="text-sm font-bold text-slate-900">{member.full_name}</span>
                <span className="text-xs text-slate-500">{member.stage_name}</span>
              </button>
            )) : <p className="px-3 py-3 text-sm text-slate-500">Anggota tidak ditemukan.</p>}
          </div>
      )}
      {selectedMember && <p className="mt-1 text-xs font-semibold text-green-700">Terpilih: {selectedMember.full_name} — {selectedMember.stage_name}</p>}
    </div>
  );
}

export function OpenMicHostManagementModal({ openMic, komika }: Props) {
  const { confirm, showAlert } = useAppDialog();
  const [hosts, setHosts] = useState<HostWithProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedKomikaId, setSelectedKomikaId] = useState('');
  const [editingHostId, setEditingHostId] = useState<string | null>(null);
  const [replacementKomikaId, setReplacementKomikaId] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const memberById = useMemo(() => new Map(komika.map((member) => [member.id, member])), [komika]);

  const loadHosts = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('open_mic_hosts')
      .select('id, open_mic_id, komika_id, stage_name, sort_order, created_at, updated_at')
      .eq('open_mic_id', openMic.id)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true });

    if (error) {
      console.error('Failed to load Open Mic hosts', error);
      setErrorMessage('Daftar MC gagal dimuat. Coba muat ulang.');
    } else {
      setHosts((data ?? []) as OpenMicHost[]);
      setErrorMessage('');
    }
    setLoading(false);
  }, [openMic.id]);

  useEffect(() => {
    void loadHosts();
  }, [loadHosts]);

  async function addHost(event: React.FormEvent) {
    event.preventDefault();
    const member = memberById.get(selectedKomikaId);
    if (!member) return;
    setSaving(true);
    const { error } = await supabase.from('open_mic_hosts').insert({
      open_mic_id: openMic.id,
      komika_id: member.id,
      stage_name: member.stage_name,
    });
    setSaving(false);
    if (error) {
      console.error('Failed to add Open Mic host', error);
      await showAlert(error.code === '23505' ? 'Anggota tersebut sudah ditetapkan sebagai MC untuk Open Mic ini.' : 'MC gagal ditambahkan.', {
        title: 'Gagal Menambahkan MC',
        variant: 'error',
      });
      return;
    }
    setSelectedKomikaId('');
    await loadHosts();
  }

  async function replaceHost(host: HostWithProfile) {
    const member = memberById.get(replacementKomikaId);
    if (!member || member.id === host.komika_id) {
      setEditingHostId(null);
      return;
    }
    setSaving(true);
    const { error } = await supabase
      .from('open_mic_hosts')
      .update({ komika_id: member.id, stage_name: member.stage_name, updated_at: new Date().toISOString() })
      .eq('id', host.id);
    setSaving(false);
    if (error) {
      console.error('Failed to replace Open Mic host', error);
      await showAlert(error.code === '23505' ? 'Anggota tersebut sudah menjadi MC di Open Mic ini.' : 'Perubahan MC gagal disimpan.', {
        title: 'Gagal Mengubah MC',
        variant: 'error',
      });
      return;
    }
    setEditingHostId(null);
    await loadHosts();
  }

  async function removeHost(host: HostWithProfile) {
    const name = host.komika?.stage_name ?? host.stage_name;
    if (!await confirm(`Hapus ${name} dari daftar MC ${openMic.title}?`, {
      title: 'Hapus MC?',
      destructive: true,
      confirmLabel: 'Ya, Hapus',
    })) return;

    setSaving(true);
    const { error } = await supabase.from('open_mic_hosts').delete().eq('id', host.id);
    if (error) {
      setSaving(false);
      console.error('Failed to remove Open Mic host', error);
      await showAlert('MC gagal dihapus.', { title: 'Gagal Menghapus MC', variant: 'error' });
      return;
    }
    setSaving(false);
    setHosts(hosts.filter((item) => item.id !== host.id));
  }

  const content = (
    <div className="space-y-4">
        <form onSubmit={(event) => void addHost(event)} className="space-y-3 rounded-2xl border border-blue-100 bg-blue-50/60 p-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <MemberProfileSelect
              id="open-mic-host-profile"
              members={komika}
              value={selectedKomikaId}
              onChange={setSelectedKomikaId}
              label="Cari Anggota Komika"
              placeholder="Ketik nama atau stage name"
              className="flex-1"
            />
            <button type="submit" disabled={!selectedKomikaId || saving} className="btn-primary shrink-0">
              <Plus className="h-4 w-4" /> Tambah MC
            </button>
          </div>
          {komika.length === 0 && <p className="text-xs font-semibold text-amber-700">Profil anggota belum tersedia untuk dipilih.</p>}
        </form>

        {errorMessage && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{errorMessage}</div>}

        <section aria-label="Daftar MC" className="rounded-2xl border border-slate-200 bg-white">
          <h3 className="rounded-t-2xl border-b border-slate-200 bg-slate-50 px-4 py-3 text-sm font-extrabold text-slate-900">Daftar MC ({hosts.length})</h3>
          {loading ? <p className="px-4 py-6 text-center text-sm text-slate-500">Memuat daftar MC...</p> : hosts.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-slate-500">Belum ada MC untuk Open Mic ini.</p>
          ) : (
            <ol className="divide-y divide-slate-100">
              {hosts.map((host) => {
                const currentMember = memberById.get(host.komika_id);
                const displayName = host.komika?.stage_name ?? currentMember?.stage_name ?? host.stage_name;
                const isEditing = editingHostId === host.id;
                const availableMembers = komika.filter((member) => member.id === host.komika_id || !hosts.some((item) => item.komika_id === member.id));
                return (
                  <li key={host.id} className="flex flex-wrap items-center gap-2 px-3 py-3 sm:px-4">
                    {isEditing ? (
                      <MemberProfileSelect
                        id={`open-mic-host-replacement-${host.id}`}
                        members={availableMembers}
                        value={replacementKomikaId}
                        onChange={setReplacementKomikaId}
                        label="Cari Pengganti MC"
                        placeholder="Ketik nama atau stage name"
                        className="flex-1"
                      />
                    ) : (
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold text-slate-900">{displayName}</span>
                        {currentMember?.full_name && <span className="block truncate text-xs text-slate-500">{currentMember.full_name}</span>}
                      </span>
                    )}
                    {isEditing ? (
                      <>
                        <button type="button" onClick={() => void replaceHost(host)} disabled={saving} className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700" aria-label={`Simpan perubahan MC ${displayName}`} title="Simpan"><Save className="h-4 w-4" /></button>
                        <button type="button" onClick={() => setEditingHostId(null)} disabled={saving} className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-600" aria-label="Batal mengubah MC" title="Batal"><X className="h-4 w-4" /></button>
                      </>
                    ) : (
                      <>
                        <button type="button" onClick={() => { setEditingHostId(host.id); setReplacementKomikaId(host.komika_id); }} disabled={saving} className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-700 disabled:opacity-40" aria-label={`Ubah MC ${displayName}`} title="Ubah"><Pencil className="h-4 w-4" /></button>
                        <button type="button" onClick={() => void removeHost(host)} disabled={saving} className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-50 text-red-700 disabled:opacity-40" aria-label={`Hapus MC ${displayName}`} title="Hapus"><Trash2 className="h-4 w-4" /></button>
                      </>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </section>

      </div>
  );

  return content;
}

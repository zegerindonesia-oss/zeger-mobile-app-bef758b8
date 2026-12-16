import { useEffect, useRef, useState } from 'react';
import { Search, Loader2, UserRound } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import type { LoyaltyMember } from './MemberScanDialog';

interface Props {
  onSelect: (member: LoyaltyMember) => void;
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
}

export function MemberSearch({ onSelect, value, onChange, placeholder = 'Cari member: nama, nomor HP, atau kode' }: Props) {
  const [local, setLocal] = useState('');
  const query = value ?? local;
  const [results, setResults] = useState<LoyaltyMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(false);
  const blurTimer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    let alive = true;
    setResults([]); setError(''); setLoading(false);
    if (query.trim().length < 2 || !expanded) return;
    setLoading(true);
    const timer = setTimeout(async () => {
      const { data, error: failure } = await supabase.rpc('search_members', { _query: query.trim() });
      if (!alive) return;
      setResults(data || []);
      setError(failure ? 'Pencarian member belum tersedia. Coba lagi.' : '');
      setLoading(false);
    }, 300);
    return () => { alive = false; clearTimeout(timer); };
  }, [query, expanded]);
  useEffect(() => () => clearTimeout(blurTimer.current), []);

  return <div className="relative min-w-0 flex-1">
    <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
    <Input value={query} placeholder={placeholder} aria-label="Cari member berdasarkan nama, nomor HP, atau kode"
      className="h-11 pl-9 rounded-xl" autoComplete="off"
      aria-expanded={expanded && query.trim().length >= 2}
      onFocus={() => { clearTimeout(blurTimer.current); setExpanded(true); }}
      onBlur={() => { blurTimer.current = setTimeout(() => setExpanded(false), 150); }}
      onKeyDown={event => { if (event.key === 'Escape') setExpanded(false); }}
      onChange={event => { setLocal(event.target.value); onChange?.(event.target.value); setExpanded(true); }} />
    {expanded && query.trim().length >= 2 && <div className="pos-member-results absolute inset-x-0 top-full z-50 mt-2 max-h-72 overflow-y-auto rounded-xl border bg-card text-card-foreground shadow-lg">
      {loading ? <div role="status" className="flex items-center gap-2 p-3 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Mencari member…</div>
        : error ? <p role="alert" className="p-3 text-sm text-destructive">{error}</p>
        : results.length === 0 ? <p className="p-3 text-sm text-muted-foreground">Member tidak ditemukan</p>
        : results.map(member => <Button key={member.id} variant="ghost" type="button" className="h-auto w-full justify-start gap-3 rounded-none px-3 py-3 text-left"
          onMouseDown={event => event.preventDefault()}
          onClick={() => { onSelect(member); setExpanded(false); if (value === undefined) setLocal(''); }}>
          <UserRound className="h-5 w-5 shrink-0 text-primary" />
          <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{member.name || 'Member'}</span>
            <span className="block text-xs font-normal text-muted-foreground">{member.phone || 'Tanpa nomor HP'}</span>
            <span className="block text-xs font-normal text-muted-foreground">{member.member_code} · {member.points ?? 0} poin</span></span>
        </Button>)}
    </div>}
  </div>;
}
import { validatePlanBenefits, planVoucherCount, type PlanBenefit } from '@/lib/plan-benefits';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { ArrowLeft, Plus, Edit, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { ImageUpload } from '@/components/shared/ImageUpload';

interface Plan { id: string; name: string; description: string | null; price: number; quota: number; period_days: number; image_url: string | null; is_active: boolean; is_best?: boolean; benefits?: PlanBenefit[]; }

export default function SubscriptionPlans() {
  const navigate = useNavigate();
  const [products, setProducts] = useState<{ id: string; name: string }[]>([]);
  const [memberships, setMemberships] = useState<any[]>([]);
  const [voucherRows, setVoucherRows] = useState<any[]>([]);
  const [items, setItems] = useState<Plan[]>([]);
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<Partial<Plan> | null>(null);

  useEffect(() => {
    document.title = 'Zeger Plan';
    void load(); void loadMembers();
    const timer = setInterval(() => {void loadMembers();},15000);
    return () => clearInterval(timer);
  }, []);
  const loadMembers = async () => {
    try {
      const subs:any[]=[]; const vouchers:any[]=[];
      for (let from=0;;from+=1000) {
        const {data,error}=await supabase.from('customer_subscriptions').select('*').order('created_at',{ascending:false}).range(from,from+999);
        if (error) throw error; subs.push(...(data || [])); if (!data || data.length<1000) break;
      }
      for (let from=0;;from+=1000) {
        const {data,error}=await supabase.from('loyalty_redemptions').select('member_id,subscription_id,reward_name,status,code,expires_at').not('subscription_id','is',null).order('created_at',{ascending:false}).range(from,from+999);
        if (error) throw error; vouchers.push(...(data || [])); if (!data || data.length<1000) break;
      }
      const ids=[...new Set(subs.map(m => m.user_id))]; const customers:any[]=[];
      for (let i=0;i<ids.length;i+=100) {const {data,error}=await supabase.from('customer_users').select('id,name,phone').in('id',ids.slice(i,i+100));if(error) throw error;customers.push(...(data || []));}
      setMemberships(subs.map(m => ({...m,customer:customers.find(c => c.id===m.user_id)})));setVoucherRows(vouchers);
    } catch(e:any) { console.error('Subscription list unavailable',e.message); }
  };
  const load = async () => {
    const plans:Plan[]=[]; const products:{id:string;name:string}[]=[];
    for(let from=0;;from+=1000) {const {data,error}=await supabase.from('subscription_plans').select('*').order('created_at',{ascending:false}).range(from,from+999);if(error) return toast.error(error.message);plans.push(...(data || []) as unknown as Plan[]);if(!data || data.length<1000)break;}
    for(let from=0;;from+=1000) {const {data,error}=await supabase.from('products').select('id,name').eq('is_active',true).order('name').range(from,from+999);if(error) return toast.error(error.message);products.push(...(data || []));if(!data || data.length<1000)break;}
    setItems(plans);setProducts(products);
  };

  const updateBenefit = (index: number, patch: Partial<PlanBenefit>) => setEdit(x => ({...x,benefits:(x?.benefits || []).map((b,i) => i===index ? {...b,...patch} : b)}));

  const save = async () => {
    if (!edit?.name) return toast.error('Nama wajib');
    const invalid = validatePlanBenefits(edit.benefits || []);
    if (invalid) return toast.error(invalid);
    if (Number(edit.price) < 0 || Number(edit.period_days) < 1) return toast.error('Harga atau masa berlaku tidak valid');
    const payload = { name: edit.name, description: edit.description || null, price: edit.price || 0, quota: planVoucherCount(edit.benefits || []), period_days: edit.period_days || 30, image_url: edit.image_url || null, is_active: edit.is_active ?? true, is_best: edit.is_best ?? false, benefits: JSON.parse(JSON.stringify((edit.benefits || []).filter(b => b.title?.trim()))) };
    const { error } = edit.id
      ? await supabase.from('subscription_plans').update(payload).eq('id', edit.id)
      : await supabase.from('subscription_plans').insert(payload);
    if (error) return toast.error(error.message);
    toast.success('Tersimpan'); setOpen(false); setEdit(null); load();
  };
  const remove = async (id: string) => {
    if (!confirm('Hapus paket ini?')) return;
    const { error } = await supabase.from('subscription_plans').delete().eq('id', id);
    if (error) return toast.error(error.message);
    load();
  };

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-5xl mx-auto">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate('/settings/app-management')}><ArrowLeft className="h-5 w-5" /></Button>
        <h1 className="text-2xl font-bold">Zeger Plan</h1>
        <Button className="ml-auto" onClick={() => { setEdit({ is_active: true, period_days: 30 }); setOpen(true); }}><Plus className="h-4 w-4 mr-1" />Tambah</Button>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {items.map(p => (
          <Card key={p.id}><CardContent className="p-4">
            <div className="flex items-start gap-3">
              {p.image_url && <img src={p.image_url} className="w-20 h-20 rounded-lg object-cover" alt="" />}
              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <p className="font-bold">{p.name}</p>
                  {!p.is_active && <span className="text-xs bg-gray-100 px-2 py-0.5 rounded">Nonaktif</span>}
                </div>
                <p className="text-sm text-gray-600">{p.description}</p>
                <p className="text-sm mt-1">Rp {p.price.toLocaleString('id-ID')} · {p.quota} kuota · {p.period_days} hari</p>
                <div className="flex gap-2 mt-2">
                  <Button size="sm" variant="outline" onClick={() => { setEdit(p); setOpen(true); }}><Edit className="h-3 w-3 mr-1" />Edit</Button>
                  <Button size="sm" variant="ghost" onClick={() => remove(p.id)}><Trash2 className="h-3 w-3 mr-1" />Hapus</Button>
                </div>
              </div>
            </div>
          </CardContent></Card>
        ))}
        {items.length === 0 && <p className="text-gray-500 text-sm">Belum ada paket</p>}
      </div>

      <section className="space-y-3 border-t pt-5"><h2 className="text-lg font-bold">Langganan & Voucher Member</h2><div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left"><th className="p-2">Member</th><th className="p-2">Paket</th><th className="p-2">Sisa voucher</th><th className="p-2">Berlaku sampai</th><th className="p-2">Voucher</th></tr></thead><tbody>{memberships.map(m => <tr key={m.id} className="border-b"><td className="p-2">{m.customer?.name || m.user_id}<div className="text-xs text-muted-foreground">{m.customer?.phone}</div></td><td className="p-2">{items.find(p => p.id===m.plan_id)?.name}</td><td className="p-2 font-bold">{m.remaining_quota}</td><td className="p-2">{new Date(m.ends_at).toLocaleDateString('id-ID')}</td><td className="p-2">{voucherRows.filter(v => v.subscription_id===m.id).map(v => <div key={v.code}>{v.reward_name} · {v.status === 'used' ? 'Terpakai' : v.expires_at && new Date(v.expires_at)<new Date() ? 'Kedaluwarsa' : 'Aktif'}</div>)}</td></tr>)}</tbody></table>{!memberships.length && <p className="py-4 text-muted-foreground">Belum ada langganan.</p>}</div></section>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-background">
          <DialogHeader><DialogTitle>{edit?.id ? 'Edit' : 'Tambah'} Paket</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Nama</Label><Input value={edit?.name || ''} onChange={e => setEdit(x => ({ ...x, name: e.target.value }))} /></div>
            <div><Label>Deskripsi</Label><Textarea value={edit?.description || ''} onChange={e => setEdit(x => ({ ...x, description: e.target.value }))} /></div>
            <div className="grid grid-cols-3 gap-2">
              <div><Label>Harga</Label><Input type="number" value={edit?.price || 0} onChange={e => setEdit(x => ({ ...x, price: parseFloat(e.target.value) || 0 }))} /></div>
              <div><Label>Kuota</Label><Input type="number" value={planVoucherCount(edit?.benefits || [])} readOnly /></div>
              <div><Label>Hari</Label><Input type="number" value={edit?.period_days || 30} onChange={e => setEdit(x => ({ ...x, period_days: parseInt(e.target.value) || 30 }))} /></div>
            </div>
            <div><Label>Gambar</Label><ImageUpload value={edit?.image_url || ''} onChange={url => setEdit(x => ({ ...x, image_url: url }))} bucket="product-images" folder="subscription" /></div>
            <div>
              <Label>Benefit (tampil di app customer)</Label>
              <div className="space-y-2 mt-1">
                {(edit?.benefits || []).map((b, i) => (
                  <div key={i} className="space-y-2 border-b pb-4">
                    <div className="flex gap-2"><Input aria-label="Judul benefit" placeholder="Free 1 Cup" value={b.title} onChange={e => updateBenefit(i,{title:e.target.value})} /><Button size="icon" variant="ghost" aria-label="Hapus benefit" onClick={() => setEdit(x => ({ ...x, benefits: (x?.benefits || []).filter((_,j) => j!==i) }))}><Trash2 className="h-4 w-4" /></Button></div>
                    <Input aria-label="Deskripsi benefit" placeholder="Deskripsi benefit" value={b.subtitle || ''} onChange={e => updateBenefit(i,{subtitle:e.target.value})} />
                    <div className="grid grid-cols-2 gap-2"><div><Label>Jenis benefit</Label><Select value={b.kind || ''} onValueChange={v => updateBenefit(i,{kind:v as PlanBenefit['kind']})}><SelectTrigger><SelectValue placeholder="Pilih jenis" /></SelectTrigger><SelectContent><SelectItem value="free_product">Menu gratis</SelectItem><SelectItem value="fixed">Potongan Rupiah</SelectItem><SelectItem value="percentage">Diskon persen</SelectItem></SelectContent></Select></div><div><Label>Jumlah voucher</Label><Input type="number" min={1} max={1000} value={b.qty ?? 1} onChange={e => updateBenefit(i,{qty:Number(e.target.value)})} /></div></div>
                    {b.kind === 'free_product' ? <Select value={b.product_id || ''} onValueChange={v => updateBenefit(i,{product_id:v})}><SelectTrigger><SelectValue placeholder="Pilih minuman/menu" /></SelectTrigger><SelectContent>{products.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select> : <div><Label>{b.kind === 'percentage' ? 'Persentase diskon' : 'Potongan Rp'}</Label><Input type="number" min={0} value={b.value || 0} onChange={e => updateBenefit(i,{value:Number(e.target.value)})} /></div>}
                    <div className="grid grid-cols-2 gap-2"><div><Label>Minimum belanja Rp</Label><Input type="number" min={0} value={b.min_transaction || 0} onChange={e => updateBenefit(i,{min_transaction:Number(e.target.value)})} /></div><div><Label>Maksimum diskon Rp</Label><Input type="number" min={0} value={b.max_discount || ''} onChange={e => updateBenefit(i,{max_discount:Number(e.target.value) || undefined})} /></div></div>
                    <ImageUpload value={b.image_url || ''} onChange={url => updateBenefit(i,{image_url:url})} bucket="product-images" folder="subscription-benefits" />
                    <Textarea aria-label="Ketentuan benefit" placeholder="Syarat dan ketentuan" value={b.terms || ''} onChange={e => updateBenefit(i,{terms:e.target.value})} />
                  </div>
                ))}
                <Button size="sm" variant="outline" onClick={() => setEdit(x => ({ ...x, benefits: [...(x?.benefits || []), { title: '', subtitle: '', qty: 1, kind: 'free_product' }] }))}><Plus className="h-3 w-3 mr-1" />Tambah benefit</Button>
              </div>
            </div>
            <div className="flex items-center justify-between"><Label>Tandai "Best"</Label><Switch checked={edit?.is_best ?? false} onCheckedChange={v => setEdit(x => ({ ...x, is_best: v }))} /></div>
            <div className="flex items-center justify-between"><Label>Aktif</Label><Switch checked={edit?.is_active ?? true} onCheckedChange={v => setEdit(x => ({ ...x, is_active: v }))} /></div>
          </div>
          <DialogFooter><Button onClick={save}>Simpan</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
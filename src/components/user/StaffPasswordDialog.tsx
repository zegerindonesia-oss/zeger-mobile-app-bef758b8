import { useState } from 'react';
import { KeyRound, Eye, EyeOff } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { manageStaffAuth } from '@/lib/staff-auth';

export function StaffPasswordDialog({ user, onClose }: { user: { id: string; full_name: string; email?: string } | null; onClose: () => void }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [visible, setVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const close = () => { setPassword(''); setConfirm(''); setVisible(false); onClose(); };
  const save = async () => {
    if (!user) return;
    if (password.length < 6) return toast.error('Password minimal 6 karakter');
    if (password !== confirm) return toast.error('Konfirmasi password tidak sama');
    setSaving(true);
    try {
      await manageStaffAuth({ action: 'reset', profileId: user.id, password });
      toast.success(`Password ${user.full_name} berhasil diganti`);
      close();
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Password gagal diganti'); }
    finally { setSaving(false); }
  };
  return <Dialog open={Boolean(user)} onOpenChange={(open) => { if (!open && !saving) close(); }}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader><DialogTitle className="flex items-center gap-2"><KeyRound className="h-5 w-5" />Ubah Password</DialogTitle><DialogDescription>{user?.full_name}<br />{user?.email}</DialogDescription></DialogHeader>
      <div className="space-y-4">
        <div className="space-y-2"><Label htmlFor="staff-new-password">Password baru</Label><div className="flex gap-2"><Input id="staff-new-password" type={visible ? 'text' : 'password'} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} disabled={saving} /><Button variant="outline" size="icon" aria-label={visible ? 'Sembunyikan password' : 'Tampilkan password'} title={visible ? 'Sembunyikan password' : 'Tampilkan password'} onClick={() => setVisible(!visible)}>{visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button></div></div>
        <div className="space-y-2"><Label htmlFor="staff-confirm-password">Ulangi password baru</Label><Input id="staff-confirm-password" type={visible ? 'text' : 'password'} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} disabled={saving} /></div>
        <Button variant="outline" disabled={saving} onClick={() => { setPassword('123456'); setConfirm('123456'); }}>Gunakan 123456</Button>
        <p className="text-sm text-muted-foreground">Password standar mudah ditebak. Gunakan sementara dan ganti setelah login. Email akun akan diverifikasi agar staf bisa masuk.</p>
        <div className="flex justify-end gap-2"><Button variant="outline" disabled={saving} onClick={close}>Batal</Button><Button disabled={saving || !password || !confirm} onClick={save}>{saving ? 'Menyimpan...' : 'Simpan Password'}</Button></div>
      </div>
    </DialogContent>
  </Dialog>;
}
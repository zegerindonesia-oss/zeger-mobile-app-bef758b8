export const bannerDestinations = [
  { value: 'menu', label: 'Menu — outlet terdekat' },
  { value: 'map', label: 'On The Wheels — Panggil Rider' },
  { value: 'vouchers', label: 'Voucher' },
  { value: 'subscription', label: 'Zeger Plan' },
  { value: 'loyalty', label: 'Tukar Poin' },
] as const;

type BannerTarget = { kind: 'internal'; view: string } | { kind: 'external'; url: string } | { kind: 'none' };

export function resolveBannerLink(link: string | null, origin: string): BannerTarget {
  const value = (link || '').trim();
  if (!value) return { kind: 'none' };
  let path = value;
  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      if (url.origin !== origin) return { kind: 'external', url: url.href };
      path = url.searchParams.get('tab') || url.pathname;
    } catch { return { kind: 'none' }; }
  }
  path = path.replace(/^\/+/, '').replace(/^customer-app\/?/, '').replace(/\/+$/, '');
  if (path === 'wheels') path = 'map';
  return bannerDestinations.some((item) => item.value === path)
    ? { kind: 'internal', view: path }
    : { kind: 'none' };
}
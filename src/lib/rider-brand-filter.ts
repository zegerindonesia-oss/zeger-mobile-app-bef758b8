export const ALL_RIDER_BRANDS = '__all';
export const UNBRANDED_RIDER_PRODUCTS = '__unbranded';
type BrandProduct = { name: string; brand?: string | null };
export function riderBrands(products: BrandProduct[]): string[] {
  return [...new Set(products.map(p => p.brand?.trim()).filter((b): b is string => Boolean(b)))].sort();
}
export function initialRiderBrand(products: BrandProduct[]): string {
  return riderBrands(products).find(b => /on\s*the\s*wheels?/i.test(b)) || ALL_RIDER_BRANDS;
}
export function filterRiderProducts<T extends BrandProduct>(products: T[], brand: string, search = ''): T[] {
  return products.filter(p =>
    (brand === ALL_RIDER_BRANDS || (brand === UNBRANDED_RIDER_PRODUCTS ? !p.brand?.trim() : p.brand?.trim() === brand)) &&
    p.name.toLowerCase().includes(search.trim().toLowerCase())
  );
}
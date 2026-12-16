/** Line notes are stored as "<modifiers joined by ', '> • <free note>" (see POSMain lineNotes). */
export const parseLineModifiers = (notes?: string | null): string[] => {
  if (!notes) return [];
  const mods = notes.split(' • ')[0];
  return mods.split(',').map((x) => x.trim()).filter(Boolean);
};

/** Map lowercased option name -> group + price from master variant groups. */
export const addonPriceMap = (groups: { name: string; options: { name: string; price: number }[] }[]) => {
  const m = new Map<string, { group: string; price: number }>();
  groups.forEach((g) => (g.options || []).forEach((o) => m.set(String(o.name).toLowerCase(), { group: g.name, price: Number(o.price) || 0 })));
  return m;
};

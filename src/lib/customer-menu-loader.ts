export interface MenuResult {
  data: unknown;
  error: unknown;
}

/** Reuse the public selling-fields-only catalog, scoped to the selected branch. */
export async function loadCustomerMenu<T>(
  branchId: string | undefined,
  request: (branchId: string) => PromiseLike<MenuResult>,
): Promise<T[]> {
  if (!branchId) return [];
  const { data, error } = await request(branchId);
  if (error) throw error;
  if (!Array.isArray(data)) throw new Error('Invalid customer menu response');
  return data as T[];
}
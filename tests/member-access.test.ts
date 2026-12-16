import { describe, expect, it } from 'bun:test';

/** Uses only the project's public browser key; no account or production record is modified. */
describe('member history and search access', () => {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  const denied = async (rpc: string, body: Record<string, unknown>) => {
    if (!url || !key) throw new Error('Project public Supabase configuration is required');
    const response = await fetch(`${url}/rest/v1/rpc/${rpc}`, {
      method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    expect([401, 403]).toContain(response.status);
  };
  it('anonymous visitors cannot search member names or phones', () => denied('search_members', { _query: 'Ita' }));
  it('anonymous visitors cannot claim a member through QR or phone lookup', () => denied('lookup_member', { _code: '081234567890' }));
  it('anonymous visitors cannot read customer purchase history', () => denied('customer_store_purchases', {}));
  it('anonymous visitors cannot obtain another customer order reference', () => denied('order_transaction_references', { _orders: ['9ccefea1-1111-2222-3333-444444444444'] }));
  it('anonymous visitors cannot activate a paid subscription', () => denied('activate_plan_purchase', {_purchase:'9ccefea1-1111-2222-3333-444444444444',_amount:9000}));
  it('anonymous visitors cannot reserve a customer voucher', () => denied('apply_order_member_voucher', {_order:'9ccefea1-1111-2222-3333-444444444444',_member:'9ccefea1-1111-2222-3333-444444444444',_code:'PLNTEST'}));
  it('anonymous visitors cannot save a cashier voucher sale', () => denied('pos_record_member_sale', {_tx:{},_items:[]}));
  it('anonymous visitors cannot save a rider voucher sale', () => denied('rider_record_member_sale', {_tx:{},_items:[],_code:'PLNTEST'}));
});
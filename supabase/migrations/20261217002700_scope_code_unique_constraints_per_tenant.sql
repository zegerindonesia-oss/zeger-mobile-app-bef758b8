-- Scope unique code constraints per tenant_id so different SaaS tenants can share product/branch/material/voucher codes safely
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_code_key;
ALTER TABLE public.products ADD CONSTRAINT products_tenant_id_code_key UNIQUE (tenant_id, code);

ALTER TABLE public.branches DROP CONSTRAINT IF EXISTS branches_code_key;
ALTER TABLE public.branches ADD CONSTRAINT branches_tenant_id_code_key UNIQUE (tenant_id, code);

ALTER TABLE public.raw_materials DROP CONSTRAINT IF EXISTS raw_materials_code_key;
ALTER TABLE public.raw_materials ADD CONSTRAINT raw_materials_tenant_id_code_key UNIQUE (tenant_id, code);

ALTER TABLE public.pos_vouchers DROP CONSTRAINT IF EXISTS pos_vouchers_code_key;
ALTER TABLE public.pos_vouchers ADD CONSTRAINT pos_vouchers_tenant_id_code_key UNIQUE (tenant_id, code);

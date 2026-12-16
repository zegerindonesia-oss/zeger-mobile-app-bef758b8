import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

export function useOrderReference(orderId?: string | null) {
  const [reference, setReference] = useState('');
  useEffect(() => {
    let alive = true;
    setReference('');
    if (!orderId) return;
    const load = async () => {
      const { data } = await supabase.rpc('order_transaction_references', { _orders: [orderId] });
      if (alive && data?.[0]) setReference(data[0].transaction_number);
    };
    void load();
    const timer = setInterval(load, 10000);
    return () => { alive = false; clearInterval(timer); };
  }, [orderId]);
  return reference;
}
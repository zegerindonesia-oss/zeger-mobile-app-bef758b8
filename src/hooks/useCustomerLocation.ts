import { useSyncExternalStore } from 'react';
import { getCustomerLocation, subscribeCustomerLocation, requestCustomerLocation } from '@/lib/customer-location';

export function useCustomerLocation() {
  const location = useSyncExternalStore(subscribeCustomerLocation, getCustomerLocation);
  return { ...location, requestLocation: requestCustomerLocation };
}
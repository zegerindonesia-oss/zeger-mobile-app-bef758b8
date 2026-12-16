export interface CustomerNavigationState {
  cxView?: string;
  cxDepth?: number;
  cxPanels?: Record<string, unknown>;
}

export function customerNavigationDepth(state: CustomerNavigationState | null | undefined): number {
  const depth = state?.cxDepth;
  return typeof depth === 'number' && Number.isInteger(depth) && depth > 0 ? depth : 0;
}

export function nextCustomerNavigation(state: CustomerNavigationState | null, view: string, replace = false): CustomerNavigationState {
  return { cxView: view, cxDepth: customerNavigationDepth(state) + (replace ? 0 : 1), cxPanels: {} };
}

export function customerViewFromLink(tab: string | null, saved: string | undefined, fallback: string) {
  if (tab === 'tracking' || tab === 'order-detail' || tab === 'orders') return 'orders';
  if (tab === 'subscription') return 'subscription';
  return saved || fallback;
}
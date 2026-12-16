import { useCallback, useEffect, useRef } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { customerNavigationDepth, customerViewFromLink, nextCustomerNavigation, type CustomerNavigationState } from '@/lib/customer-navigation';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';

/** One browser history entry per customer screen, including legacy order links. */
export function useCustomerNavigation<T extends string>(initial: T) {
  const location = useLocation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const state = location.state as CustomerNavigationState | null;
  const view = customerViewFromLink(params.get('tab'), state?.cxView, initial) as T;
  const setView = useCallback((next: T, replace = false) => {
    const clean = new URLSearchParams(location.search);
    clean.delete('tab'); clean.delete('id'); clean.delete('orderId');
    if (next === view && clean.toString() === params.toString() && !replace) return;
    navigate({ pathname: location.pathname, search: clean.toString() }, {
      replace, state: nextCustomerNavigation(location.state, next, replace),
    });
  }, [location, navigate, params, view]);
  const goBack = useCallback((fallback: T) => {
    if (customerNavigationDepth(location.state) > 0) navigate(-1);
    else setView(fallback, true);
  }, [location.state, navigate, setView]);
  const setOrderParams = useCallback((next: Record<string, string>, replace = false) => {
    navigate({ pathname: location.pathname, search: new URLSearchParams(next).toString() }, {
      replace, state: nextCustomerNavigation(location.state, view, replace),
    });
  }, [location, navigate, view]);
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [location.key]);
  const nativeBack = useRef(() => goBack(initial));
  nativeBack.current = () => goBack(initial);
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let disposed = false;
    let remove: (() => Promise<void>) | undefined;
    App.addListener('backButton', () => nativeBack.current()).then(listener => {
      if (disposed) void listener.remove();
      else remove = () => listener.remove();
    });
    return () => { disposed = true; void remove?.(); };
  }, []);
  return { view, setView, goBack, setOrderParams, locationKey: location.key, depth: customerNavigationDepth(state) };
}

/** Profile/auth subpages share browser history without discarding the underlying screen. No credentials enter history state. */
export function useCustomerPanel<T>(key: string, initial: T) {
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as CustomerNavigationState | null;
  const value = (state?.cxPanels?.[key] ?? initial) as T;
  const setValue = useCallback((next: T | ((previous: T) => T)) => {
    const resolved = typeof next === 'function' ? (next as (previous: T) => T)(value) : next;
    if (resolved === value) return;
    navigate({ pathname: location.pathname, search: location.search }, { state: {
      ...location.state, cxDepth: customerNavigationDepth(location.state) + 1,
      cxPanels: { ...state?.cxPanels, [key]: resolved },
    } });
  }, [location, navigate, state?.cxPanels, key, value]);
  const back = useCallback(() => {
    if (customerNavigationDepth(location.state) > 0) navigate(-1);
    else navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: {
      ...location.state, cxPanels: { ...state?.cxPanels, [key]: initial },
    } });
  }, [location, navigate, state?.cxPanels, key, initial]);
  return [value, setValue, back] as const;
}

/** Back closes the currently open sheet before leaving its screen. */
export function useCustomerOverlay(key: string, open: boolean, close: () => void) {
  const [panel, setPanel, back] = useCustomerPanel<boolean>(key, false);
  const closeRef = useRef(close);
  const registered = useRef(false);
  const previousOpen = useRef(false);
  closeRef.current = close;
  useEffect(() => {
    if (open && !previousOpen.current) setPanel(true);
    if (!open && previousOpen.current && panel) back();
    previousOpen.current = open;
  }, [open, panel, setPanel, back]);
  useEffect(() => {
    if (panel && open) registered.current = true;
    if (!panel && open && registered.current) { registered.current = false; closeRef.current(); }
    if (!open) registered.current = false;
  }, [panel, open]);
}
export type CxLang = 'id' | 'en';
export const LANG_KEY = 'zeger_cx_lang';
export const getLang = (): CxLang => { try { return localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'id'; } catch { return 'id'; } };
export const setLang = (l: CxLang) => { try { localStorage.setItem(LANG_KEY, l); } catch { /* ignore */ } };

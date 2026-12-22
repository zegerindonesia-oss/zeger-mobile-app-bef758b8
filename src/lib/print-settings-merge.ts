import type { PrintSettings } from './pos-printing';

export type PrintSettingsScope = 'all' | 'design' | 'printers';
// Separate editors must not overwrite each other's stale copy of branch settings.
export function mergePrintSettings(current: PrintSettings, draft: PrintSettings, scope: PrintSettingsScope): PrintSettings {
  if (scope === 'printers') return { ...current, printers: draft.printers, appOrder: draft.appOrder };
  if (scope === 'design') return { ...current, receiptHeader: draft.receiptHeader, receiptFooter: draft.receiptFooter, layout: draft.layout, waTemplate: draft.waTemplate };
  return { ...current, ...draft };
}
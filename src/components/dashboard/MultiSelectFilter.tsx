import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

interface Props {
  label: string;
  allLabel: string;
  options: { id: string; name: string }[];
  /** Empty array means "all". */
  value: string[];
  onChange: (ids: string[]) => void;
  icon?: ReactNode;
  className?: string;
}

/** Checkbox multi-select with a "select all" row; an empty selection means all items. */
export const MultiSelectFilter = ({ label, allLabel, options, value, onChange, icon, className = "" }: Props) => {
  const [q, setQ] = useState("");
  const all = value.length === 0 || value.length === options.length;
  const shown = options.filter((o) => o.name?.toLowerCase().includes(q.toLowerCase()));
  const toggle = (id: string) => {
    const base = value.length === 0 ? options.map((o) => o.id) : value;
    const next = base.includes(id) ? base.filter((x) => x !== id) : [...base, id];
    onChange(next.length === options.length ? [] : next);
  };
  const summary = all ? allLabel : value.length === 1 ? options.find((o) => o.id === value[0])?.name || `1 ${label}` : `${value.length} ${label}`;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" aria-label={label} className={`flex h-8 items-center gap-1 rounded-full border border-gray-200 bg-white px-3 text-xs ${className}`}>
          {icon}<span className="truncate max-w-[9rem]">{summary}</span><ChevronDown className="ml-auto h-3.5 w-3.5 opacity-60" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-2 bg-white">
        {options.length > 6 && <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari..." className="mb-2 h-8 text-xs" />}
        <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs font-semibold hover:bg-gray-50 border-b mb-1">
          <Checkbox checked={all} onCheckedChange={() => onChange(all ? [options[0]?.id].filter(Boolean) as string[] : [])} />
          {allLabel}
        </label>
        <div className="max-h-60 overflow-y-auto">
          {shown.map((o) => (
            <label key={o.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs hover:bg-gray-50">
              <Checkbox checked={all || value.includes(o.id)} onCheckedChange={() => toggle(o.id)} />
              <span className="truncate">{o.name}</span>
            </label>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
};

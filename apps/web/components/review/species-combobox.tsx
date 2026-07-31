"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import type {
  PokemonSpeciesOption,
  PokemonSpeciesSearchResponse,
} from "@/lib/review/types";

const SEARCH_DEBOUNCE_MS = 250;

export function SpeciesCombobox({
  describedBy,
  error,
  initialOption,
  initialQuery,
  onValueChange,
}: {
  describedBy?: string;
  error?: string;
  initialOption: PokemonSpeciesOption | null;
  initialQuery: string;
  onValueChange?: () => void;
}) {
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState(initialOption?.label ?? initialQuery);
  const [selected, setSelected] = useState(initialOption);
  const [results, setResults] = useState<PokemonSpeciesOption[]>(
    initialOption ? [initialOption] : [],
  );
  const [activeIndex, setActiveIndex] = useState(initialOption ? 0 : -1);
  const [status, setStatus] = useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open || query === selected?.label) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setStatus("loading");
      try {
        const response = await fetch(
          `/api/pokemon-species/search?q=${encodeURIComponent(query)}&limit=50`,
          { signal: controller.signal },
        );
        if (!response.ok) throw new Error("search failed");
        const payload = (await response.json()) as PokemonSpeciesSearchResponse;
        if (!Array.isArray(payload.items)) throw new Error("invalid search response");
        setResults(payload.items);
        setActiveIndex(payload.items.length > 0 ? 0 : -1);
        setStatus("ready");
      } catch (searchError) {
        if (searchError instanceof DOMException && searchError.name === "AbortError") {
          return;
        }
        setResults([]);
        setActiveIndex(-1);
        setStatus("error");
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [open, query, selected?.label]);

  function choose(option: PokemonSpeciesOption) {
    setSelected(option);
    setQuery(option.label);
    setResults([option]);
    setActiveIndex(0);
    setOpen(false);
    setStatus("idle");
    onValueChange?.();
  }

  return (
    <div
      className="relative"
      onBlur={(event) => {
        if (!rootRef.current?.contains(event.relatedTarget)) setOpen(false);
      }}
      ref={rootRef}
    >
      <input name="speciesId" type="hidden" value={selected?.id ?? ""} />
      <Input
        aria-activedescendant={
          open && activeIndex >= 0
            ? `${listboxId}-option-${results[activeIndex]?.id}`
            : undefined
        }
        aria-autocomplete="list"
        aria-controls={listboxId}
        aria-describedby={describedBy}
        aria-expanded={open}
        aria-invalid={Boolean(error)}
        autoComplete="off"
        id="speciesQuery"
        onChange={(event) => {
          setQuery(event.target.value);
          setSelected(null);
          setOpen(true);
          onValueChange?.();
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setOpen(false);
            return;
          }
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
            setActiveIndex((current) => {
              if (results.length === 0) return -1;
              const direction = event.key === "ArrowDown" ? 1 : -1;
              return (current + direction + results.length) % results.length;
            });
            return;
          }
          if (event.key === "Enter" && open && activeIndex >= 0) {
            event.preventDefault();
            const option = results[activeIndex];
            if (option) choose(option);
          }
        }}
        placeholder="搜尋繁中、英文、slug 或圖鑑編號"
        required
        role="combobox"
        type="search"
        value={query}
      />
      {open ? (
        <div
          className="absolute z-20 mt-2 max-h-72 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl"
          id={listboxId}
          role="listbox"
        >
          {status === "loading" ? (
            <p className="px-3 py-3 text-sm text-slate-500" role="status">
              搜尋物種中…
            </p>
          ) : null}
          {status === "error" ? (
            <p className="px-3 py-3 text-sm text-red-700" role="alert">
              搜尋失敗，請稍後再試。
            </p>
          ) : null}
          {status === "ready" && results.length === 0 ? (
            <p className="px-3 py-3 text-sm text-slate-500" role="status">
              找不到完全或部分符合的正式物種。
            </p>
          ) : null}
          {results.map((option, index) => (
            <div
              aria-selected={selected?.id === option.id}
              className={`cursor-pointer rounded-lg px-3 py-2 text-sm ${
                index === activeIndex
                  ? "bg-indigo-50 text-indigo-950"
                  : "text-slate-800 hover:bg-slate-50"
              }`}
              id={`${listboxId}-option-${option.id}`}
              key={option.id}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => choose(option)}
              role="option"
            >
              {option.label}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

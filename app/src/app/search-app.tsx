"use client";

import { useRef, useState, type FormEvent } from "react";
import { CheckIcon, ChevronsUpDownIcon, XIcon } from "lucide-react";
import type { ChunkHit, SearchOutcome } from "../search";
import { DESCRIPTION, EXAMPLES } from "../examples";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

const AUDIENCES = ["Particuliers", "Professionnels"];
const SNIPPET_LENGTH = 280;

type Selection = { audience: string[]; theme: string[] };

function toggle(list: string[], value: string): string[] {
  return list.includes(value)
    ? list.filter((v) => v !== value)
    : [...list, value];
}

const NO_FILTERS: Selection = { audience: [], theme: [] };

function clearLabel({ audience, theme }: Selection): string | null {
  if (audience.length && theme.length) return "Chercher sans filtres";
  if (theme.length) return "Chercher dans tous les thèmes";
  if (audience.length) return "Chercher pour tous les publics";
  return null;
}

function snippet(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > SNIPPET_LENGTH
    ? `${flat.slice(0, SNIPPET_LENGTH).trimEnd()}…`
    : flat;
}

export function SearchApp({
  themes,
  initialError = null,
}: {
  themes: string[];
  initialError?: string | null;
}) {
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState<Selection>(NO_FILTERS);
  // Filters the shown results were searched with, so highlighting matches
  // what was queried rather than what is selected now.
  const [searched, setSearched] = useState<Selection | null>(null);
  const [results, setResults] = useState<ChunkHit[] | null>(null);
  const [empty, setEmpty] = useState<SearchOutcome["empty"]>(null);
  const [error, setError] = useState<string | null>(initialError);
  const [loading, setLoading] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const latest = useRef(0);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void runSearch(query, selection);
  }

  function changeSelection(next: Selection) {
    setSelection(next);
    if (query.trim()) void runSearch(query, next);
  }

  function runExample(example: string) {
    setQuery(example);
    void runSearch(example, selection);
  }

  async function runSearch(text: string, active: Selection) {
    if (!text.trim()) return;
    const id = ++latest.current;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: text, ...active }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error ?? "Erreur de recherche");
      if (id !== latest.current) return;
      setResults(body.results);
      setEmpty(body.empty);
      setSearched(active);
    } catch (e) {
      if (id !== latest.current) return;
      setError(e instanceof Error ? e.message : "Erreur de recherche");
    } finally {
      if (id === latest.current) setLoading(false);
    }
  }

  const showOnboarding = !results && !error;

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:py-16">
      <h1 className="mb-8 font-serif text-3xl tracking-wide sm:text-4xl">
        Recherche Service-Public
      </h1>
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <Input
            type="search"
            aria-label="Votre question"
            placeholder="Comment renouveler mon passeport ?"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1"
          />
          <ToggleGroup
            type="multiple"
            aria-label="Public"
            value={selection.audience}
            onValueChange={(audience) =>
              changeSelection({ ...selection, audience })
            }
            className="sm:w-auto"
          >
            {AUDIENCES.map((a) => (
              <ToggleGroupItem key={a} value={a}>
                {a}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <Button type="submit" disabled={loading}>
            {loading ? "Recherche…" : "Rechercher"}
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Popover open={themeOpen} onOpenChange={setThemeOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                role="combobox"
                aria-label="Thèmes"
                aria-expanded={themeOpen}
              >
                Thèmes
                <ChevronsUpDownIcon className="opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-72">
              <Command>
                <CommandInput placeholder="Chercher un thème…" />
                <CommandList>
                  <CommandEmpty>Aucun thème trouvé.</CommandEmpty>
                  <CommandGroup>
                    {themes.map((t) => {
                      const on = selection.theme.includes(t);
                      return (
                        <CommandItem
                          key={t}
                          value={t}
                          onSelect={() =>
                            changeSelection({
                              ...selection,
                              theme: toggle(selection.theme, t),
                            })
                          }
                        >
                          <CheckIcon
                            className={cn(on ? "opacity-100" : "opacity-0")}
                          />
                          {t}
                        </CommandItem>
                      );
                    })}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
          {selection.theme.map((t) => (
            <Badge key={t} variant="secondary" className="gap-1 pr-1">
              {t}
              <button
                type="button"
                aria-label={`Retirer ${t}`}
                onClick={() =>
                  changeSelection({
                    ...selection,
                    theme: selection.theme.filter((v) => v !== t),
                  })
                }
                className="rounded-sm p-0.5 hover:bg-primary/10"
              >
                <XIcon className="size-3" />
              </button>
            </Badge>
          ))}
        </div>
      </form>

      {showOnboarding && (
        <section className="mt-10" data-testid="onboarding">
          <p className="text-muted-foreground">{DESCRIPTION}</p>
          <ul className="mt-4 flex flex-wrap gap-2">
            {EXAMPLES.map((example) => (
              <li key={example}>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-auto whitespace-normal py-1.5 text-left font-normal"
                  onClick={() => runExample(example)}
                >
                  {example}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {error && (
        <p role="alert" className="mt-6 text-red-800">
          {error}
        </p>
      )}
      {results && searched && empty && (
        <div className="mt-8 space-y-3" data-testid="no-match">
          <p>
            {empty === "no-good-matches"
              ? "Aucun résultat pertinent"
              : "Aucun document ne correspond aux filtres"}
            {clearLabel(searched) && " avec les filtres actuels"}.
          </p>
          {clearLabel(searched) && (
            <Button
              type="button"
              variant="outline"
              disabled={loading}
              onClick={() => changeSelection(NO_FILTERS)}
            >
              {clearLabel(searched)}
            </Button>
          )}
        </div>
      )}
      {results && searched && !empty && (
        <ol className="mt-8 space-y-4" data-testid="results">
          {results.map((hit) => (
            <ResultCard
              key={hit.docId}
              hit={hit}
              activeThemes={searched.theme}
            />
          ))}
        </ol>
      )}
    </main>
  );
}

function ResultCard({
  hit,
  activeThemes,
}: {
  hit: ChunkHit;
  activeThemes: string[];
}) {
  return (
    <li>
      <Card>
        <a
          href={hit.url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-lg font-medium text-primary hover:underline"
        >
          {hit.title}
        </a>
        <p className="text-sm text-muted-foreground">
          {hit.surtitle}
          {hit.theme.map((t) => (
            <span key={t}>
              {" › "}
              <span
                className={
                  activeThemes.includes(t)
                    ? "rounded-sm bg-accent px-1 font-medium text-foreground"
                    : ""
                }
              >
                {t}
              </span>
            </span>
          ))}
        </p>
        {hit.context.length > 0 && (
          <p className="text-sm text-muted-foreground">
            {hit.context.join(" › ")}
          </p>
        )}
        <p className="mt-1 text-sm leading-relaxed">{snippet(hit.text)}</p>
        <div className="mt-2 flex gap-2">
          {hit.audience.map((a) => (
            <Badge key={a} variant="sage">
              {a}
            </Badge>
          ))}
        </div>
      </Card>
    </li>
  );
}

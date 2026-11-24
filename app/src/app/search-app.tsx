"use client";

import { useState, type FormEvent } from "react";
import type { ChunkHit, SearchOutcome } from "../search";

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

export function SearchApp({ themes }: { themes: string[] }) {
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState<Selection>({
    audience: [],
    theme: [],
  });
  // Filters the shown results were searched with, so highlighting matches
  // what was queried rather than what is ticked now.
  const [searched, setSearched] = useState<Selection | null>(null);
  const [results, setResults] = useState<ChunkHit[] | null>(null);
  const [empty, setEmpty] = useState<SearchOutcome["empty"]>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    return runSearch(selection);
  }

  async function runSearch(active: Selection) {
    if (!query.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, ...active }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Erreur de recherche");
      setResults(body.results);
      setEmpty(body.empty);
      setSearched(active);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur de recherche");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="mb-6 text-2xl font-semibold">Recherche Service-Public</h1>
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="flex gap-2">
          <input
            type="search"
            aria-label="Votre question"
            placeholder="Comment renouveler mon passeport ?"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1 rounded border border-slate-300 bg-white px-3 py-2"
          />
          <button
            type="submit"
            disabled={loading}
            className="rounded bg-blue-700 px-4 py-2 text-white disabled:opacity-50"
          >
            {loading ? "Recherche…" : "Rechercher"}
          </button>
        </div>
        <fieldset className="flex flex-wrap gap-3">
          <legend className="mb-1 text-sm font-medium">Public</legend>
          {AUDIENCES.map((a) => (
            <label key={a} className="flex items-center gap-1 text-sm">
              <input
                type="checkbox"
                checked={selection.audience.includes(a)}
                onChange={() =>
                  setSelection((s) => ({
                    ...s,
                    audience: toggle(s.audience, a),
                  }))
                }
              />
              {a}
            </label>
          ))}
        </fieldset>
        <fieldset className="flex flex-wrap gap-x-4 gap-y-1">
          <legend className="mb-1 text-sm font-medium">Thème</legend>
          {themes.map((t) => (
            <label key={t} className="flex items-center gap-1 text-sm">
              <input
                type="checkbox"
                checked={selection.theme.includes(t)}
                onChange={() =>
                  setSelection((s) => ({ ...s, theme: toggle(s.theme, t) }))
                }
              />
              {t}
            </label>
          ))}
        </fieldset>
      </form>

      {error && (
        <p role="alert" className="mt-6 text-red-700">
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
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setSelection(NO_FILTERS);
                void runSearch(NO_FILTERS);
              }}
              className="rounded border border-blue-700 px-3 py-1.5 text-blue-800 disabled:opacity-50"
            >
              {clearLabel(searched)}
            </button>
          )}
        </div>
      )}
      {results && searched && !empty && (
        <ol className="mt-8 space-y-4">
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
    <li className="rounded border border-slate-200 bg-white p-4">
      <a
        href={hit.url}
        target="_blank"
        rel="noopener noreferrer"
        className="text-lg font-medium text-blue-800 hover:underline"
      >
        {hit.title}
      </a>
      <p className="mt-1 text-sm text-slate-600">
        {hit.surtitle}
        {hit.theme.map((t) => (
          <span key={t}>
            {" › "}
            <span
              className={
                activeThemes.includes(t)
                  ? "rounded bg-yellow-200 px-1 font-medium text-slate-900"
                  : ""
              }
            >
              {t}
            </span>
          </span>
        ))}
      </p>
      {hit.context.length > 0 && (
        <p className="mt-1 text-sm text-slate-500">{hit.context.join(" › ")}</p>
      )}
      <p className="mt-2 text-sm">{snippet(hit.text)}</p>
      <div className="mt-3 flex gap-2">
        {hit.audience.map((a) => (
          <span
            key={a}
            className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700"
          >
            {a}
          </span>
        ))}
      </div>
    </li>
  );
}

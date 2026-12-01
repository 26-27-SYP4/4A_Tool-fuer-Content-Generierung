"use client";

import { useState } from "react";

type CrawledPage = {
  url: string;
  titel: string;
  meta_beschreibung: string;
  h1: string;
  text: string;
  linksGefunden: number;
};

export default function Home() {
  const [url, setUrl] = useState("https://example.com");
  const [maxPages, setMaxPages] = useState(10);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seiten, setSeiten] = useState<CrawledPage[]>([]);

  async function handleCrawl(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSeiten([]);

    try {
      const res = await fetch("/api/crawl", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, maxPages }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Fehler beim Crawlen.");
      } else {
        setSeiten(data.seiten || []);
      }
    } catch {
      setError("Netzwerkfehler beim Aufruf der Crawler-Route.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ padding: "2rem", fontFamily: "sans-serif", maxWidth: "900px" }}>
      <h1>SEO-Tool Dashboard</h1>
      <p>Crawler-Test mit Cheerio</p>

      <form
        onSubmit={handleCrawl}
        style={{ display: "flex", gap: "0.5rem", marginTop: "1rem", flexWrap: "wrap" }}
      >
        <input
          type="text"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://example.com"
          style={{ padding: "0.5rem", flex: "1", minWidth: "240px" }}
          required
        />
        <input
          type="number"
          min={1}
          max={50}
          value={maxPages}
          onChange={(e) => setMaxPages(Number(e.target.value))}
          style={{ padding: "0.5rem", width: "80px" }}
          title="Max. Seiten"
        />
        <button
          type="submit"
          disabled={loading}
          style={{ padding: "0.5rem 1rem", cursor: "pointer" }}
        >
          {loading ? "Crawle..." : "Crawler starten"}
        </button>
      </form>

      {error && (
        <p style={{ color: "crimson", marginTop: "1rem" }}>
          Fehler: {error}
        </p>
      )}

      {seiten.length > 0 && (
        <div style={{ marginTop: "2rem" }}>
          <h2>Gefundene Seiten ({seiten.length})</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            {seiten.map((seite) => (
              <div
                key={seite.url}
                style={{
                  border: "1px solid #ccc",
                  borderRadius: "6px",
                  padding: "1rem",
                }}
              >
                <div>
                  <strong>URL:</strong> {seite.url}
                </div>
                <div>
                  <strong>Title:</strong> {seite.titel || "–"}
                </div>
                <div>
                  <strong>Meta Description:</strong> {seite.meta_beschreibung || "–"}
                </div>
                <div>
                  <strong>H1:</strong> {seite.h1 || "–"}
                </div>
                <div>
                  <strong>Interne Links:</strong> {seite.linksGefunden}
                </div>
                <p style={{ marginTop: "0.5rem", fontSize: "0.9rem" }}>
                  <strong>Textauszug:</strong> {seite.text || "–"}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </main>
  );
}
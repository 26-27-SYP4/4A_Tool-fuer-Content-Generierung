export type CrawledPage = {
  url: string;
  titel: string;
  meta_beschreibung: string;
  h1: string;
  ueberschriften: string[];
  text: string;
  linksGefunden: number;
};

export type CrawlSeiteInsert = {
  kunde_id: string;
  url: string;
  titel: string | null;
  inhalt: string | null;
};

/**
 * Formatiert alle gecrawlten Informationen einer Seite strukturiert fuer
 * die Spalte `crawl_seiten.inhalt`, sodass Meta-Beschreibung, H1, Ueberschriften
 * (H1-H3) und Haupttext beim Speichern erhalten bleiben.
 */
export function formatCrawlInhalt(page: CrawledPage): string {
  const abschnitte: string[] = [];

  if (page.meta_beschreibung.trim()) {
    abschnitte.push(`Meta-Beschreibung: ${page.meta_beschreibung.trim()}`);
  }

  if (page.h1.trim()) {
    abschnitte.push(`H1: ${page.h1.trim()}`);
  }

  if (page.ueberschriften.length > 0) {
    const uniqueHeadings = Array.from(
      new Set(page.ueberschriften.map((h) => h.trim()).filter(Boolean))
    );
    if (uniqueHeadings.length > 0) {
      abschnitte.push(
        `Überschriften:\n${uniqueHeadings.map((h) => `- ${h}`).join("\n")}`
      );
    }
  }

  if (page.text.trim()) {
    abschnitte.push(`Text:\n${page.text.trim()}`);
  }

  return abschnitte.join("\n\n");
}

/**
 * Wandelt Crawl-Ergebnisse in Schema-kompatible Zeilen fuer `crawl_seiten` um
 * und verhindert doppelte URLs innerhalb desselben Durchlaufs.
 */
export function toCrawlSeitenRows(
  kundeId: string,
  pages: CrawledPage[]
): CrawlSeiteInsert[] {
  const seenUrls = new Set<string>();
  const rows: CrawlSeiteInsert[] = [];

  for (const page of pages) {
    const normalizedUrl = page.url.trim();
    if (!normalizedUrl || seenUrls.has(normalizedUrl)) continue;
    seenUrls.add(normalizedUrl);

    const formattedInhalt = formatCrawlInhalt(page);
    rows.push({
      kunde_id: kundeId,
      url: normalizedUrl,
      titel: page.titel.trim() || null,
      inhalt: formattedInhalt || null,
    });
  }

  return rows;
}

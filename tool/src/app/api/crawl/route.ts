import { NextResponse } from "next/server";
import * as cheerio from "cheerio";
import { requireAuth } from "@/lib/auth-server";
import { CRAWLER_USER_AGENT, fetchRobotsPolicy } from "@/lib/robots";
import { toCrawlSeitenRows, type CrawledPage } from "@/lib/crawl-format";

const MAX_TEXT_LENGTH = 5000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function POST(req: Request) {
  try {
    // 1. Serverseitige Auth-Pruefung (nur eingeloggte Mitarbeiter duerfen crawlen)
    const auth = await requireAuth(req);
    if (auth.errorResponse) {
      return auth.errorResponse;
    }
    const { supabase } = auth;

    const body = (await req.json()) as {
      url?: unknown;
      kunde_id?: unknown;
      maxPages?: unknown;
    } | null;
    const startUrlRaw = typeof body?.url === "string" ? body.url.trim() : "";
    const kundeId =
      typeof body?.kunde_id === "string" ? body.kunde_id.trim() : "";
    const maxPages =
      typeof body?.maxPages === "number" && body.maxPages > 0
        ? Math.min(Math.floor(body.maxPages), 50)
        : 15;

    if (!startUrlRaw) {
      return NextResponse.json(
        { error: "Bitte eine gültige URL angeben." },
        { status: 400 }
      );
    }

    let startUrl: URL;
    try {
      startUrl = new URL(startUrlRaw);
      if (startUrl.protocol !== "http:" && startUrl.protocol !== "https:") {
        throw new Error("Unsupported protocol");
      }
      startUrl.hash = "";
    } catch {
      return NextResponse.json(
        { error: "Ungültiges URL-Format (z. B. https://example.com)." },
        { status: 400 }
      );
    }

    // 2. robots.txt der Ziel-Domain abrufen und beachten
    const robots = await fetchRobotsPolicy(startUrl.origin);

    const visited = new Set<string>();
    const queue: string[] = [startUrl.toString()];
    const results: CrawledPage[] = [];
    let uebersprungenDurchRobots = 0;
    let lastRequestAt = 0;

    while (queue.length > 0 && results.length < maxPages) {
      const currentUrlStr = queue.shift()!;
      if (visited.has(currentUrlStr)) continue;
      visited.add(currentUrlStr);

      let currentUrl: URL;
      try {
        currentUrl = new URL(currentUrlStr);
      } catch {
        continue;
      }

      if (!robots.isAllowed(currentUrl)) {
        uebersprungenDurchRobots += 1;
        continue;
      }

      // 3. Rate-Limiting: maximal 1 Anfrage pro Sekunde (bzw. Crawl-Delay aus robots.txt)
      if (lastRequestAt > 0) {
        const elapsed = Date.now() - lastRequestAt;
        const waitMs = robots.crawlDelayMs - elapsed;
        if (waitMs > 0) {
          await sleep(waitMs);
        }
      }
      lastRequestAt = Date.now();

      try {
        const response = await fetch(currentUrlStr, {
          headers: {
            "User-Agent": CRAWLER_USER_AGENT,
          },
          signal: AbortSignal.timeout(8000),
        });

        const contentType = response.headers.get("content-type") || "";
        if (!response.ok || !contentType.includes("text/html")) {
          continue;
        }

        const html = await response.text();
        const $ = cheerio.load(html);

        $("script, style, noscript, svg").remove();

        const titel = $("title").first().text().trim();
        const meta_beschreibung =
          $('meta[name="description"]').attr("content")?.trim() || "";
        const h1 = $("h1").first().text().trim();

        const ueberschriften: string[] = [];
        $("h1, h2, h3").each((_, el) => {
          const heading = $(el).text().replace(/\s+/g, " ").trim();
          if (heading) {
            ueberschriften.push(heading);
          }
        });

        const rawText = $("main").text().trim() || $("body").text().trim();
        const text = rawText.replace(/\s+/g, " ").trim();

        const discoveredInternalLinks: string[] = [];
        $("a[href]").each((_, el) => {
          const href = $(el).attr("href");
          if (!href) return;

          try {
            const resolved = new URL(href, currentUrlStr);
            if (
              resolved.origin === startUrl.origin &&
              (resolved.protocol === "http:" || resolved.protocol === "https:")
            ) {
              resolved.hash = "";
              const cleanUrl = resolved.toString();
              discoveredInternalLinks.push(cleanUrl);
              if (
                !visited.has(cleanUrl) &&
                !queue.includes(cleanUrl) &&
                robots.isAllowed(resolved)
              ) {
                queue.push(cleanUrl);
              }
            }
          } catch {
            // Ungueltige href-Attribute ignorieren
          }
        });

        results.push({
          url: currentUrlStr,
          titel,
          meta_beschreibung,
          h1,
          ueberschriften,
          text: text.slice(0, MAX_TEXT_LENGTH),
          linksGefunden: discoveredInternalLinks.length,
        });
      } catch {
        continue;
      }
    }

    // 4. Schema-kompatibles, duplikatfreies Speichern in `crawl_seiten` mit authentifiziertem User-Client
    let gespeichert = false;

    if (kundeId && results.length > 0) {
      const rows = toCrawlSeitenRows(kundeId, results);

      // Alte Crawl-Seiten des Kunden entfernen, damit mehrfaches Crawlen keine Duplikate erzeugt
      const { error: deleteError } = await supabase
        .from("crawl_seiten")
        .delete()
        .eq("kunde_id", kundeId);

      if (deleteError) {
        console.error("Supabase-Fehler beim Bereinigen alter crawl_seiten:", deleteError);
        return NextResponse.json(
          {
            error: `Crawl erfolgreich, aber Bereinigen alter Crawl-Daten fehlgeschlagen: ${deleteError.message}`,
          },
          { status: 500 }
        );
      }

      const { error: dbError } = await supabase
        .from("crawl_seiten")
        .insert(rows);

      if (dbError) {
        console.error("Supabase-Fehler beim Speichern:", dbError);
        return NextResponse.json(
          {
            error: `Crawl erfolgreich, aber Speichern in Supabase fehlgeschlagen: ${dbError.message}`,
          },
          { status: 500 }
        );
      }

      gespeichert = true;
    }

    return NextResponse.json({
      success: true,
      startUrl: startUrl.toString(),
      anzahlSeiten: results.length,
      robotsTxtGefunden: robots.found,
      uebersprungenDurchRobots,
      rateLimitMs: robots.crawlDelayMs,
      gespeichert,
      seiten: results,
    });
  } catch (err) {
    console.error("Crawler-Fehler:", err);
    return NextResponse.json(
      { error: "Unerwarteter Fehler beim Crawlen." },
      { status: 500 }
    );
  }
}

# Projektstatus & Arbeitspakete (Sprint-Planung)

**Stand:** 16.12.2026 (Basis: `main` nach Merge von PR #37)  
**Benotung / Sprintwechsel:** 23.12.2026 (Restbudget aktueller Sprint: ca. **2 Stunden** für Steuerung, Testing & Abnahme)  
**Grundlage:** Abgleich von `/docs` (`Anforderungen.md`, `Fachkonzept.md`, `SolutionDesign.md`, `Risiko.md`, `StakeholderAnalyse.md`, `Entscheidung_Cloudflare.md`, `Arbeiten_mit_KI.md`, `KRUGAblauf.bpmn`) mit dem aktuellen Code-Stand in `tool/`, `testseite/` und `supabase/`.

---

## 1. Aktueller Ist-Stand auf `main` (Basis bereits fertig)

- **Datenbank & Storage (`supabase/`):** 6 Tabellen (`kunden`, `crawl_seiten`, `suchbegriffe`, `vorlagen`, `beitraege`, `bilder`), SEO-CHECK-Constraints (`titel <= 100`, `meta_titel <= 60`, `meta_beschreibung <= 160`), Status-Check, RLS-Policies, `blog-images`-Bucket und Seed-Vorlage (`supabase/seed.sql`).
- **Tool-Fundament (`tool/`):**
  - Supabase Auth (Login/Logout im Dashboard + serverseitige Bearer-Token-Prüfung in `tool/src/lib/auth-server.ts`).
  - Kundenverwaltung (`kunden` anlegen, filtern, löschen) in `tool/src/app/page.tsx`.
  - Regelkonformer Cheerio-Crawler in `tool/src/app/api/crawl/route.ts` inkl. `robots.txt`-Parser (`tool/src/lib/robots.ts`), Rate-Limiting (max. 1 Anfrage/s), max. 50 Seiten, strukturiertem Format (`tool/src/lib/crawl-format.ts`) und duplikatfreiem Speichern in `crawl_seiten`.
  - Cloudflare-Deployment über `@opennextjs/cloudflare` (`tool/wrangler.jsonc`, `tool/open-next.config.ts`) und `tool/.env.example` eingerichtet.
- **Testseite-Fundament (`testseite/`):** Basispräsenz für *„Malerei Beispiel“* (`/`, `/leistungen/[slug]`, `/ueber-uns`, `/kontakt`, `/blog`-Platzhalter, `public/robots.txt`), `testseite/.env.example` und Live-Cloudflare-Deployment.

---

## 2. Aktueller Sprint (bis 23.12.2026) — End-to-End MVP (~2 Stunden Steuerungs- & Testbudget)

> **Sprint-Ziel:** Durchgängiger, live testbarer End-to-End-Durchlauf auf beiden Cloudflare-URLs: **Website crawlen → KI-Unternehmensprofil → Mangools-Keywords → KI-Blogbeitrag (5-Block-Schema) → Prüfen & Veröffentlichen → Echtzeit-Anzeige auf der Testseite inkl. SEO-Meta-Tags & Schema.org-FAQs.**

---

### AP 1: Kunden-Workspace & KI-Unternehmensprofil (Etappe 2 – Gemini Prompt 1)
*Geschätzter Nutzer-Aufwand (Test & Abnahme): ~20 Min.*

- **Fachliche User Story:**  
  Als Content-Manager bei KRUG möchte ich aus den gecrawlten Seiten eines Kunden per Klick automatisch ein faktenbasiertes Unternehmensprofil und passende SEO-Startbegriffe auf österreichischem Deutsch generieren, einsehen und bei Bedarf anpassen können.

- **Technische Sub-Tasks („huckepack“):**
  - [ ] `@google/genai` und `zod` in `tool/package.json` installieren; `GEMINI_API_KEY` für lokale & Cloudflare-Umgebung nutzen.
  - [ ] Zentrale `zod`-Schemas in `tool/src/lib/schemas.ts` anlegen (`KundenProfilSchema` mit Zielgruppe, Leistungen, Region, Tonalität und `startbegriffe: string[]`).
  - [ ] Wiederverwendbaren Gemini-Helper `tool/src/lib/gemini.ts` erstellen (JSON-Ausgabe, System-Instruction für österreichisches Deutsch & striktes Halluzinationsverbot, `zod`-Validierung inkl. max. 1 automatischem Retry bei ungültigem JSON).
  - [ ] Authentifizierte API-Route `tool/src/app/api/profile/route.ts` implementieren: lädt `crawl_seiten` des Kunden und `prompt_1` aus `vorlagen`, ruft Gemini auf und speichert das Ergebnis in `kunden.profil` sowie `kunden.startbegriffe`.
  - [ ] Kunden-Detailseite `tool/src/app/kunden/[id]/page.tsx` mit Etappen-Struktur anlegen und jede Kundenkarte in `tool/src/app/page.tsx` dorthin verlinken.
  - [ ] UI-Komponente `tool/src/components/ProfilSection.tsx` umsetzen (Profil generieren/aktualisieren, Profil anzeigen, `startbegriffe` bearbeiten & speichern).

- **Akzeptanzkriterium:**
  - **Lokal:** Klick auf „Firmenprofil erstellen“ bei *Malerei Beispiel* speichert valides JSON in `kunden.profil` und `kunden.startbegriffe` ohne erfundene Fakten/Preise; `POST /api/profile` ohne Login liefert `401`.
  - **Cloudflare:** Auf der Live-Tool-URL lässt sich `/kunden/[id]` öffnen, das Profil live generieren und bleibt nach Reload erhalten.

---

### AP 2: Automatisierte Keyword-Recherche & Vorfilterung (Etappe 3 – Mangools API)
*Geschätzter Nutzer-Aufwand (Test & Abnahme): ~25 Min.*

- **Fachliche User Story:**  
  Als Content-Manager möchte ich zu den Startbegriffen eines Kunden automatisch verwandte Keywords mit Suchvolumen und Schwierigkeit über Mangools abrufen, wobei schwache oder unpassende Begriffe automatisch aussortiert werden und unser API-Budget streng geschützt bleibt, damit ich das beste Keyword für einen Blogbeitrag auswählen kann.

- **Technische Sub-Tasks („huckepack“):**
  - [ ] Code-seitige Filter-Logik in `tool/src/lib/keyword-filter.ts` implementieren (Ausschluss bei Suchvolumen `< 20`, Konkurrenzmarken, unpassender Kaufabsicht sowie Deduplizierung & Ranking).
  - [ ] Mangools-Client `tool/src/lib/mangools.ts` für `/kwfinder/related-keywords` bauen:
    - [ ] Hard-Limit auf maximal **9 API-Aufrufe pro Durchlauf** (`docs/Risiko.md`).
    - [ ] HTTP-`429`-Behandlung: Warteschleife anhand `retry_after` bei Rate-Limit, aber sofortiger harter Abbruch mit klarer Meldung bei Credit-Limit.
  - [ ] Authentifizierte API-Route `tool/src/app/api/keywords/route.ts` erstellen: liest `kunden.startbegriffe` & `kunden.profil`, ruft Mangools ab, filtert im Code und speichert Ergebnisse per Upsert in `suchbegriffe` (`unique(kunde_id, begriff)`).
  - [ ] UI-Komponente `tool/src/components/KeywordSection.tsx` in `tool/src/app/kunden/[id]/page.tsx` integrieren: Button „Keywords recherchieren“, sortierbare Tabelle (`begriff`, `suchvolumen`, `schwierigkeit`), API-Call-Zähler und Ziel-Keyword-Auswahl (`ausgewaehlt = true`).

- **Akzeptanzkriterium:**
  - **Lokal:** Ein Durchlauf führt max. 9 Mangools-Calls aus, verwirft Begriffe mit Suchvolumen `< 20` und speichert die Ergebnisse per Upsert in `suchbegriffe`; ein ausgewählter Begriff wird als `ausgewaehlt = true` markiert.
  - **Cloudflare:** Auf der Live-Tool-URL liefert die Keyword-Recherche echte Mangools-Metriken (oder eine klare UI-Fehlermeldung bei erschöpften Credits) und speichert die Auswahl persistent.

---

### AP 3: KI-Blogbeitrags-Generierung im strikten 5-Block-Schema (Etappe 4 – Gemini Prompt 2)
*Geschätzter Nutzer-Aufwand (Test & Abnahme): ~25 Min.*

- **Fachliche User Story:**  
  Als Content-Manager möchte ich für ein ausgewähltes Keyword per Klick einen vollständigen, faktengetreuen SEO-Blogbeitrag auf österreichischem Deutsch erzeugen lassen, der strikt aus den fünf erlaubten Inhaltsblöcken (Überschrift, Absatz, Bildplatzhalter, Liste, FAQ) besteht und als Entwurf gespeichert wird.

- **Technische Sub-Tasks („huckepack“):**
  - [ ] Striktes Blog-Schema (`BeitragGenerationSchema`) in `tool/src/lib/schemas.ts` ergänzen: `titel` (<= 100 Zeichen), `meta_titel` (<= 60 Zeichen), `meta_beschreibung` (<= 160 Zeichen), `slug` und `inhalt` als diskriminierte Union ausschließlich aus `ueberschrift`, `absatz`, `bild` (inkl. `prompt` & `alt`), `liste` und `faq`.
  - [ ] Slug-Normalisierung & Kollisionsprüfung in `tool/src/lib/slug.ts` umsetzen (Umlaute `ä/ö/ü/ß` sauber auflösen, Eindeutigkeit pro Kunde sicherstellen).
  - [ ] Authentifizierte API-Route `tool/src/app/api/generate-post/route.ts` erstellen: lädt `kunden.profil`, `crawl_seiten`, gewähltes Keyword (`suchbegriffe`) sowie `prompt_2`/`wireframe` aus `vorlagen`, ruft Gemini via `tool/src/lib/gemini.ts` (+ 1x Auto-Retry) auf und speichert den Artikel mit `status = 'entwurf'` in `beitraege`.
  - [ ] Beitragsliste & Trigger in `tool/src/components/BeitraegeSection.tsx` (eingebunden in `tool/src/app/kunden/[id]/page.tsx`) anlegen: Button „Beitrag generieren“, Status-Badge (`entwurf` / `veroeffentlicht` / `offline`) und Link zur Prüfansicht.

- **Akzeptanzkriterium:**
  - **Lokal:** `POST /api/generate-post` erzeugt einen validen Datensatz in `beitraege` (`status = 'entwurf'`), hält alle DB-Längenlimits (100 / 60 / 160) ein, nutzt ausschließlich die 5 Block-Typen inkl. FAQ-Block und bleibt faktengetreu auf österreichischem Deutsch.
  - **Cloudflare:** Auf der Live-Tool-URL wird ein kompletter Blog-Entwurf ohne Timeout erzeugt und erscheint sofort in der Beitragsliste des Kunden.

---

### AP 4: Basis-Prüfansicht & Freigabe-Workflow (Etappe 5 – MVP-Publish)
*Geschätzter Nutzer-Aufwand (Test & Abnahme): ~20 Min.*

- **Fachliche User Story:**  
  Als Content-Manager möchte ich einen KI-Entwurf vor der Veröffentlichung prüfen, Titel, SEO-Metadaten und Texte direkt korrigieren und den Beitrag per Klick veröffentlichen oder wieder offline nehmen können.

- **Technische Sub-Tasks („huckepack“):**
  - [ ] Beitrags-Detail-/Prüfseite `tool/src/app/kunden/[id]/beitraege/[beitragId]/page.tsx` erstellen (lädt den Beitrag aus `beitraege`).
  - [ ] Metadaten-Komponente `tool/src/components/editor/MetaEditor.tsx` mit Live-Zeichenzählern und Validierung gegen die DB-Limits (`titel <= 100`, `meta_titel <= 60`, `meta_beschreibung <= 160`) umsetzen.
  - [ ] Basis-Bearbeitungsansicht `tool/src/components/editor/BasicBlockReview.tsx` für die 5 Block-Typen erstellen (Texte, Listenpunkte und FAQ-Antworten direkt prüf- und änderbar).
  - [ ] Speicher- & Status-Aktionen einbauen: „Entwurf speichern“ (mit `zod`-Check vor Update), „Veröffentlichen“ (`status = 'veroeffentlicht'`), „Offline nehmen“ (`status = 'offline'`) sowie Direktlink zur Testseiten-URL (`/blog/<slug>`).

- **Akzeptanzkriterium:**
  - **Lokal:** Änderungen an Metadaten und Textblöcken werden in Supabase gespeichert; Zeichenlimits verhindern ungültige Updates; Statuswechsel auf `'veroeffentlicht'` bzw. `'offline'` wird sofort in der DB übernommen.
  - **Cloudflare:** Ein im Live-Tool geprüfter Beitrag lässt sich per Klick veröffentlichen und behält alle Änderungen nach Reload.

---

### AP 5: Dynamische Blog-Anbindung, SEO-Meta-Tags & Schema.org auf der Testseite
*Geschätzter Nutzer-Aufwand (Test & Abnahme): ~25 Min. (inkl. E2E-Abnahme)*

- **Fachliche User Story:**  
  Als Website-Besucher und für Suchmaschinen möchte ich freigegebene Blogbeiträge sofort und ohne Cache-Verzögerung auf der Testseite lesen können – sauber als HTML gerendert, mit korrekten SEO-Meta-Tags und Schema.org-FAQ-Strukturdaten –, während Entwürfe und offline gesetzte Beiträge strikt verborgen bleiben.

- **Technische Sub-Tasks („huckepack“):**
  - [ ] `@supabase/supabase-js` in `testseite/package.json` installieren und Client in `testseite/src/lib/supabase.ts` anlegen.
  - [ ] Blog-Übersicht `testseite/src/app/blog/page.tsx` auf `export const dynamic = "force-dynamic"` umstellen: lädt bei jedem Seitenaufruf alle `beitraege` mit `status = 'veroeffentlicht'` (optional gefiltert nach `NEXT_PUBLIC_KUNDE_ID`) live aus Supabase und verlinkt auf `/blog/[slug]`.
  - [ ] Beitrags-Detailseite `testseite/src/app/blog/[slug]/page.tsx` (`export const dynamic = "force-dynamic"`) anlegen:
    - [ ] Lädt Beitrag anhand `slug` + `status = 'veroeffentlicht'`; bei unbekanntem Slug, `entwurf` oder `offline` wird `notFound()` (HTTP 404) zurückgegeben.
    - [ ] `generateMetadata` mit `meta_titel` und `meta_beschreibung` implementieren.
    - [ ] Block-Renderer `testseite/src/components/BlogBlockRenderer.tsx` für alle 5 Block-Typen (`ueberschrift`, `absatz`, `bild`, `liste`, `faq`) erstellen.
    - [ ] Valides **Schema.org JSON-LD** (`<script type="application/ld+json">`) für `FAQPage` (aus allen `faq`-Blöcken) und `BlogPosting` ausgeben.

- **Akzeptanzkriterium:**
  - **Lokal:** Entwürfe liefern unter `/blog/<slug>` HTTP `404`. Nach „Veröffentlichen“ im Tool erscheint der Beitrag beim nächsten Reload sofort auf `/blog` und `/blog/<slug>` mit `<title>`, `<meta name="description">` und gültigem `FAQPage`-JSON-LD im HTML-Quelltext.
  - **Cloudflare:** Kompletter End-to-End-Durchlauf auf den beiden Live-Workers-URLs (im Tool veröffentlichen → ohne Redeploy sofort live auf `https://4a-tool-fuer-content-generierung-testsite.thalhammern23076.workers.dev/blog` sichtbar).

---

## 3. Nächster Sprint (nach dem 23.12.2026) — Erweiterungen, Bilder, Voll-Editor & Feinschliff

> **Sprint-Ziel:** Alle verbleibenden KRUG-Detailanforderungen (WebP-Bildpipeline, vollwertiger Block-Editor, BPMN-Neu-Generierung, SERP-Vertiefung, Vorlagen-Verwaltung, Tests & Abnahme-Dokumentation) vollständig abschließen.

---

### AP 6: KI-Bildgenerierung, WebP-Pipeline (800px & 1600px) & Supabase Storage

- **Fachliche User Story:**  
  Als Content-Manager möchte ich, dass zu den Bildbeschreibungen meines Beitrags automatisch passende Symbolbilder erzeugt, platzsparend als WebP in 800 px und 1600 px im Supabase Storage abgelegt und responsiv im Blog ausgespielt werden.

- **Technische Sub-Tasks („huckepack“):**
  - [ ] Bildgenerierung über Gemini Image Generation in `tool/src/lib/gemini-image.ts` (inkl. max. 1 Retry) implementieren.
  - [ ] WebP-Konvertierung & Skalierung (`800px` und `1600px`) in `tool/src/lib/image-processing.ts` kapseln (`sharp` für Node.js + Cloudflare-Workers-kompatible Verarbeitung bzw. Fallback sicherstellen).
  - [ ] Authentifizierte API-Route `tool/src/app/api/generate-image/route.ts` umsetzen: lädt beide WebP-Dateien in den Bucket `blog-images`, schreibt Referenzen in `bilder` (`beitrag_id`, `storage_pfad`, `breite`, `format: 'webp'`) und aktualisiert den `bild`-Block in `beitraege.inhalt`.
  - [ ] Supabase-Migration `supabase/migrations/<timestamp>_bilder_public_read.sql` für öffentlichen Lesezugriff auf `bilder` veröffentlichter Beiträge anlegen.
  - [ ] `testseite/src/components/BlogBlockRenderer.tsx` um responsives `<img srcSet="... 800w, ... 1600w" sizes="..." alt="..." />` erweitern.

- **Akzeptanzkriterium:**
  - **Lokal:** `POST /api/generate-image` erzeugt zwei `.webp`-Dateien (800 px & 1600 px) in `blog-images`, legt die Datensätze in `bilder` an und bindet die Bilder im Beitrag ein.
  - **Cloudflare:** Bildgenerierung läuft ohne Runtime-Fehler im Live-Tool und die WebP-Bilder laden auf der Live-Testseite responsiv im `<img srcSet>`.

---

### AP 7: Vollwertiger Block-Editor (Verschieben, Hinzufügen, Löschen & Bild neu generieren)

- **Fachliche User Story:**  
  Als Content-Manager möchte ich im Editor nicht nur Texte anpassen, sondern Blöcke frei verschieben, neue Blöcke aus den 5 erlaubten Typen einfügen, überflüssige Blöcke entfernen und einzelne Bilder gezielt neu generieren lassen.

- **Technische Sub-Tasks („huckepack“):**
  - [ ] `tool/src/components/editor/BasicBlockReview.tsx` zu einem vollwertigen `tool/src/components/editor/BlockEditor.tsx` ausbauen.
  - [ ] Aktionen pro Block umsetzen: Nach oben / Nach unten verschieben, Löschen, neuen Block (`ueberschrift`, `absatz`, `bild`, `liste`, `faq`) an beliebiger Position hinzufügen.
  - [ ] Spezifische Block-Steuerung ergänzen: H2/H3-Auswahl bei `ueberschrift`, Listeneinträge hinzufügen/löschen/umschalten (`bullet`/`nummeriert`), FAQ-Paare hinzufügen/löschen.
  - [ ] Bild-Block-Aktionen einbauen: Bildvorschau, Alt-Text & Prompt bearbeiten sowie Button „Bild neu generieren“ (Aufruf von `/api/generate-image` mit Ladezustand).

- **Akzeptanzkriterium:**
  - **Lokal:** Alle 5 Block-Typen lassen sich hinzufügen, verschieben, bearbeiten und löschen; „Bild neu generieren“ ersetzt das Bild im Block und speichert den neuen Zustand sauber in `beitraege`.
  - **Cloudflare:** Die geänderte Block-Reihenfolge und neu generierte Bilder werden nach dem Speichern exakt so auf der Live-Testseite gerendert.

---

### AP 8: BPMN-Neu-Generierungs-Schleife, Mehrere Entwürfe & SERP-Vertiefung

- **Fachliche User Story:**  
  Als Content-Manager möchte ich einen unpassenden Blog-Entwurf mit kurzem Feedback-Hinweis komplett neu generieren lassen, mehrere Entwürfe pro Kunde verwalten und bei Bedarf genauere SERP-Schwierigkeitswerte für Top-Keywords abrufen.

- **Technische Sub-Tasks („huckepack“):**
  - [ ] `tool/src/app/api/generate-post/route.ts` um optionales `feedback` (Redakteurs-Hinweis) und sauberes Neu-Generieren/Überschreiben bestehender Entwürfe (ohne `unique(suchbegriff_id)`-Fehler) gemäß `docs/KRUGAblauf.bpmn` erweitern.
  - [ ] Button „Beitrag neu generieren“ mit Feedback-Feld und Sicherheitsabfrage in `tool/src/app/kunden/[id]/beitraege/[beitragId]/page.tsx` ergänzen.
  - [ ] Mangools-Client `tool/src/lib/mangools.ts` optional um `/kwfinder/serps` für die Top-Kandidaten (strikt innerhalb des 9-Calls-Limits pro Durchlauf) erweitern.
  - [ ] Filter- und Status-Tabs (`Alle`, `Entwürfe`, `Veröffentlicht`, `Offline`) in `tool/src/components/BeitraegeSection.tsx` einbauen.

- **Akzeptanzkriterium:**
  - **Lokal:** Ein Klick auf „Beitrag neu generieren“ ersetzt den Entwurf ohne DB-Constraint-Fehler; die Mangools-Recherche überschreitet auch mit SERP-Check nie 9 API-Calls.
  - **Cloudflare:** Auf dem Live-Tool lassen sich Entwürfe gezielt neu generieren und nach Status filtern.

---

### AP 9: Vorlagen-/Prompt-Verwaltung & Dashboard-Fortschrittsübersicht

- **Fachliche User Story:**  
  Als Content-Manager möchte ich auf einen Blick im Haupt-Dashboard sehen, wie weit jeder Kunde im Workflow ist, und die KI-Vorlagen (`prompt_1`, `prompt_2`) zentral im Tool anpassen können, ohne dafür direkt in die Datenbank gehen zu müssen.

- **Technische Sub-Tasks („huckepack“):**
  - [ ] Dashboard `tool/src/app/page.tsx` um Status-Badges pro Kunde erweitern (Anzahl `crawl_seiten`, Profil erstellt, Keywords vorhanden, Anzahl veröffentlichter `beitraege`).
  - [ ] Neue Seite `tool/src/app/vorlagen/page.tsx` + Navigation im Header anlegen, um Einträge aus `vorlagen` (`name`, `prompt_1`, `prompt_2`) anzusehen und zu bearbeiten (das 5-Block-`wireframe` bleibt gegen ungültige Typen geschützt).
  - [ ] Vorlagen-Auswahl in `tool/src/components/ProfilSection.tsx` und `tool/src/components/BeitraegeSection.tsx` ermöglichen.

- **Akzeptanzkriterium:**
  - **Lokal:** Das Dashboard zeigt aktuelle Fortschritts-Badges je Kunde; Änderungen an einer Vorlage unter `/vorlagen` werden in Supabase gespeichert und beim nächsten Gemini-Aufruf verwendet.
  - **Cloudflare:** Vorlagen-Verwaltung und Dashboard-Badges funktionieren im Live-Tool nach Login fehlerfrei.

---

### AP 10: Automatisierte Tests, KI-Konventionen & KRUG-Abnahme-Dokumentation

- **Fachliche User Story:**  
  Als Auftraggeber (KRUG) und Entwicklerteam möchten wir sicherstellen, dass Kernlogik automatisiert getestet ist, das Projekt anhand der `ReadME.md` auf einem leeren Supabase-Projekt reproduzierbar startet und alle Projektkonventionen sauber dokumentiert sind.

- **Technische Sub-Tasks („huckepack“):**
  - [ ] Test-Runner (z. B. `vitest`) in `tool/package.json` einrichten und Unit-Tests für `tool/src/lib/robots.ts`, `tool/src/lib/keyword-filter.ts`, `tool/src/lib/schemas.ts`, `tool/src/lib/slug.ts` und `tool/src/lib/crawl-format.ts` schreiben.
  - [ ] `ReadME.md` im Repo-Root vollständig ausarbeiten (Node.js-Version, Einrichtung mit leerem Supabase-Projekt & Migrationen, alle Umgebungsvariablen, Start-/Build-/Deploy-Befehle für `tool/` & `testseite/`, Live-URLs).
  - [ ] KI-Projektregeln in `CLAUDE.md` und `.github/copilot-instructions.md` gemäß `docs/Arbeiten_mit_KI.md` anlegen sowie kleinere Abweichungen in `docs/SolutionDesign.md` (6 statt 4 Tabellen) bereinigen.
  - [ ] End-to-End-Abnahmecheck (inkl. Schema Markup Validator & Cloudflare-Preview für beide Apps) durchführen.

- **Akzeptanzkriterium:**
  - **Lokal:** `npm test`, `npx tsc --noEmit` und `npm run build` laufen in `tool/` und `testseite/` komplett grün; ein Setup-Durchlauf exakt nach `ReadME.md` funktioniert ohne undokumentierte Schritte.
  - **Cloudflare:** Beide Live-Deployments (`tool` & `testseite`) bestehen den vollständigen End-to-End-Abnahmetest ohne Konsolen- oder Serverfehler.

---

## 4. Übersicht der Sprint-Aufteilung

| Sprint | Pakete | Fokus | Zieltermin |
| :--- | :--- | :--- | :--- |
| **Aktueller Sprint (MVP)** | **AP 1 – AP 5** | Profil (Gemini 1) → Keywords (Mangools) → Blogpost (Gemini 2) → Basis-Prüfung & Freigabe → Live-Blog auf Testseite (SEO + Schema.org) | **23.12.2026** (~2 h Nutzer-Zeit) |
| **Nächster Sprint (Vollausbau)** | **AP 6 – AP 10** | WebP-Bildpipeline (800/1600px) → Voll-Editor → BPMN-Neu-Generierung & SERP → Vorlagen-UI & Dashboard-Status → Tests & Abnahme-Doku | **Nach 23.12.2026** |

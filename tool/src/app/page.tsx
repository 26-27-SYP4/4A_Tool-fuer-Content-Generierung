"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { toCrawlSeitenRows, type CrawledPage } from "@/lib/crawl-format";
import type { User } from "@supabase/supabase-js";

type Kunde = {
  id: string;
  name: string;
  url: string;
  profil?: Record<string, unknown> | null;
  startbegriffe?: unknown;
  created_at?: string;
};

export default function Home() {
  // Auth-States
  const [user, setUser] = useState<User | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Kunden-States
  const [kunden, setKunden] = useState<Kunde[]>([]);
  const [suchfilter, setSuchfilter] = useState("");
  const [name, setName] = useState("");
  const [kundeUrl, setKundeUrl] = useState("");
  const [kundenLoading, setKundenLoading] = useState(false);
  const [kundenError, setKundenError] = useState<string | null>(null);

  // Crawler-States
  const [aktiverKunde, setAktiverKunde] = useState<Kunde | null>(null);
  const [url, setUrl] = useState("https://example.com");
  const [maxPages, setMaxPages] = useState("10");
  const [loading, setLoading] = useState(false);
  const [savingCrawl, setSavingCrawl] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [robotsInfo, setRobotsInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [seiten, setSeiten] = useState<CrawledPage[]>([]);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user ?? null);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  async function ladeKunden() {
    setKundenLoading(true);
    setKundenError(null);

    const { data, error } = await supabase
      .from("kunden")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      setKundenError(`Fehler beim Laden: ${error.message}`);
    } else {
      setKunden((data as Kunde[]) || []);
    }
    setKundenLoading(false);
  }

  useEffect(() => {
    ladeKunden();
  }, [user]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      setAuthError(error.message);
    } else {
      setPassword("");
    }
    setAuthLoading(false);
  }

  async function handleLogout() {
    await supabase.auth.signOut();
  }

  async function handleKundeErstellen(e: React.FormEvent) {
    e.preventDefault();
    setKundenError(null);

    if (!user) {
      setKundenError("Bitte zuerst oben rechts einloggen, um Kunden anzulegen.");
      return;
    }

    const cleanName = name.trim();
    const cleanUrl = kundeUrl.trim();
    if (!cleanName || !cleanUrl) return;

    const { data, error } = await supabase
      .from("kunden")
      .insert([{ name: cleanName, url: cleanUrl }])
      .select()
      .single();

    if (error) {
      setKundenError(`Speichern fehlgeschlagen: ${error.message}`);
      return;
    }

    if (data) {
      setKunden((prev) => [data as Kunde, ...prev]);
      setName("");
      setKundeUrl("");
    }
  }

  async function handleKundeLoeschen(kunde: Kunde) {
    setKundenError(null);

    if (!user) {
      setKundenError("Bitte zuerst oben rechts einloggen, um Kunden zu löschen.");
      return;
    }

    if (!window.confirm(`Kunden „${kunde.name}“ wirklich löschen?`)) {
      return;
    }

    const { error } = await supabase.from("kunden").delete().eq("id", kunde.id);

    if (error) {
      setKundenError(`Löschen fehlgeschlagen: ${error.message}`);
      return;
    }

    setKunden((prev) => prev.filter((k) => k.id !== kunde.id));
    if (aktiverKunde?.id === kunde.id) {
      setAktiverKunde(null);
      setSeiten([]);
      setSaveMessage(null);
      setRobotsInfo(null);
    }
  }

  async function handleCrawlSpeichern() {
    if (!aktiverKunde || seiten.length === 0) return;

    if (!user) {
      setError("Bitte zuerst einloggen, um Crawl-Ergebnisse zu speichern.");
      return;
    }

    setSavingCrawl(true);
    setSaveMessage(null);
    setError(null);

    const rows = toCrawlSeitenRows(aktiverKunde.id, seiten);

    // Vorherige Crawl-Seiten des Kunden loeschen, damit keine Duplikate entstehen
    const { error: deleteError } = await supabase
      .from("crawl_seiten")
      .delete()
      .eq("kunde_id", aktiverKunde.id);

    if (deleteError) {
      setError(`Bereinigen alter Crawl-Daten fehlgeschlagen: ${deleteError.message}`);
      setSavingCrawl(false);
      return;
    }

    const { error } = await supabase.from("crawl_seiten").insert(rows);

    if (error) {
      setError(`Speichern in crawl_seiten fehlgeschlagen: ${error.message}`);
    } else {
      setSaveMessage(
        `${rows.length} Seiten (inkl. H1, Überschriften & Meta) für „${aktiverKunde.name}“ duplikatfrei in Supabase gespeichert.`
      );
    }

    setSavingCrawl(false);
  }

  function getEffectiveMaxPages(): number {
    const parsed = Number(maxPages);
    if (maxPages.trim() === "" || Number.isNaN(parsed) || parsed < 1) {
      return 10;
    }
    return Math.min(Math.floor(parsed), 50);
  }

  async function runCrawl(targetUrl: string, kunde: Kunde | null = null) {
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData.session?.access_token;

    if (!accessToken) {
      setError("Bitte zuerst oben rechts einloggen, um den Crawler zu starten.");
      return;
    }

    const effectiveMaxPages = getEffectiveMaxPages();
    setMaxPages(String(effectiveMaxPages));
    setAktiverKunde(kunde);
    setLoading(true);
    setError(null);
    setSaveMessage(null);
    setRobotsInfo(null);
    setSeiten([]);

    try {
      const res = await fetch("/api/crawl", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          url: targetUrl,
          maxPages: effectiveMaxPages,
          kunde_id: kunde?.id,
        }),
      });

      const data = (await res.json()) as {
        error?: string;
        seiten?: CrawledPage[];
        robotsTxtGefunden?: boolean;
        uebersprungenDurchRobots?: number;
        rateLimitMs?: number;
        gespeichert?: boolean;
      };
      if (!res.ok) {
        setError(data.error || "Fehler beim Crawlen.");
      } else {
        const gefundeneSeiten = (data.seiten as CrawledPage[]) || [];
        setSeiten(gefundeneSeiten);

        const robotsStatus = data.robotsTxtGefunden
          ? `robots.txt geprüft (${data.uebersprungenDurchRobots || 0} blockiert, Limit ${Math.round((data.rateLimitMs || 1000) / 1000)}s/Req)`
          : `keine robots.txt gefunden (Limit ${Math.round((data.rateLimitMs || 1000) / 1000)}s/Req)`;
        setRobotsInfo(robotsStatus);

        if (data.gespeichert && kunde) {
          setSaveMessage(
            `${gefundeneSeiten.length} Seiten (inkl. H1, Überschriften & Meta) für „${kunde.name}“ automatisch und duplikatfrei in Supabase gespeichert.`
          );
        }
      }
    } catch {
      setError("Netzwerkfehler beim Aufruf der Crawler-Route.");
    } finally {
      setLoading(false);
    }
  }

  async function handleCrawl(e: React.FormEvent) {
    e.preventDefault();
    await runCrawl(url, null);
  }

  function handleKundeCrawlen(kunde: Kunde) {
    setUrl(kunde.url);
    void runCrawl(kunde.url, kunde);
  }

  const gefilterteKunden = kunden.filter(
    (k) =>
      k.name.toLowerCase().includes(suchfilter.toLowerCase()) ||
      k.url.toLowerCase().includes(suchfilter.toLowerCase())
  );

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      {/* Top Navbar */}
      <header
        style={{
          background: "var(--surface)",
          borderBottom: "1px solid var(--border)",
          padding: "1rem 2rem",
        }}
      >
        <div
          style={{
            maxWidth: "1280px",
            margin: "0 auto",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "1rem",
            flexWrap: "wrap",
          }}
        >
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
              <h1 style={{ margin: 0, fontSize: "1.35rem", fontWeight: 700 }}>
                SEO-Tool Dashboard
              </h1>
              <span className="badge">SEO-Blog-Werkstatt</span>
            </div>
            <p style={{ margin: "0.15rem 0 0", fontSize: "0.85rem", color: "var(--text-muted)" }}>
              Kundenverwaltung &amp; Website-Crawler
            </p>
          </div>

          {/* Auth Bereich */}
          <div>
            {user ? (
              <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                <span
                  style={{
                    fontSize: "0.85rem",
                    padding: "0.35rem 0.75rem",
                    borderRadius: "999px",
                    background: "var(--success-bg)",
                    color: "var(--success)",
                    fontWeight: 500,
                  }}
                >
                  ● {user.email}
                </span>
                <button type="button" onClick={handleLogout} className="btn">
                  Logout
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleLogin}
                style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}
              >
                <input
                  type="email"
                  placeholder="E-Mail"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="input"
                  style={{ width: "190px" }}
                />
                <input
                  type="password"
                  placeholder="Passwort"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="input"
                  style={{ width: "160px" }}
                />
                <button type="submit" disabled={authLoading} className="btn btn-primary">
                  {authLoading ? "Logge ein..." : "Einloggen"}
                </button>
              </form>
            )}
            {authError && (
              <p style={{ color: "var(--danger)", fontSize: "0.8rem", margin: "0.35rem 0 0" }}>
                {authError}
              </p>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        style={{
          maxWidth: "1280px",
          width: "100%",
          margin: "0 auto",
          padding: "1.75rem 2rem 3rem",
          flex: 1,
        }}
      >
        <div className="dashboard-grid">
          {/* LINKE SPALTE: Kunden anlegen & Kundenübersicht */}
          <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
            {/* Karte: Neuer Kunde */}
            <section className="card">
              <h2 style={{ margin: "0 0 0.25rem", fontSize: "1.05rem" }}>
                Neuen Kunden anlegen
              </h2>
              <p style={{ margin: "0 0 1rem", fontSize: "0.85rem", color: "var(--text-muted)" }}>
                Firma mit Start-URL in Supabase hinterlegen.
              </p>

              <form
                onSubmit={handleKundeErstellen}
                style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}
              >
                <div>
                  <label
                    style={{
                      display: "block",
                      fontSize: "0.8rem",
                      fontWeight: 600,
                      marginBottom: "0.3rem",
                    }}
                  >
                    Kundenname
                  </label>
                  <input
                    type="text"
                    placeholder="z. B. KRUG software solutions"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="input"
                  />
                </div>

                <div>
                  <label
                    style={{
                      display: "block",
                      fontSize: "0.8rem",
                      fontWeight: 600,
                      marginBottom: "0.3rem",
                    }}
                  >
                    Website-URL
                  </label>
                  <input
                    type="url"
                    placeholder="https://beispiel.at"
                    value={kundeUrl}
                    onChange={(e) => setKundeUrl(e.target.value)}
                    required
                    className="input"
                  />
                </div>

                <button type="submit" className="btn btn-primary" style={{ marginTop: "0.25rem" }}>
                  + Kunden speichern
                </button>
              </form>

              {kundenError && (
                <div
                  style={{
                    marginTop: "0.85rem",
                    padding: "0.65rem 0.85rem",
                    borderRadius: "8px",
                    background: "var(--danger-bg)",
                    color: "var(--danger)",
                    fontSize: "0.85rem",
                  }}
                >
                  {kundenError}
                </div>
              )}
            </section>

            {/* Karte: Kundenliste */}
            <section className="card">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "0.85rem",
                }}
              >
                <h2 style={{ margin: 0, fontSize: "1.05rem" }}>Kundenübersicht</h2>
                <span className="badge">{kunden.length} gesamt</span>
              </div>

              {kunden.length > 3 && (
                <div style={{ marginBottom: "0.85rem" }}>
                  <input
                    type="search"
                    placeholder="Kunden suchen..."
                    value={suchfilter}
                    onChange={(e) => setSuchfilter(e.target.value)}
                    className="input"
                  />
                </div>
              )}

              {kundenLoading ? (
                <p style={{ color: "var(--text-muted)", fontSize: "0.9rem" }}>
                  Lade Kunden...
                </p>
              ) : gefilterteKunden.length === 0 ? (
                <div
                  style={{
                    padding: "1.5rem 1rem",
                    textAlign: "center",
                    borderRadius: "8px",
                    background: "var(--surface-subtle)",
                    color: "var(--text-muted)",
                    fontSize: "0.9rem",
                  }}
                >
                  {kunden.length === 0
                    ? "Noch keine Kunden angelegt."
                    : "Keine passenden Kunden gefunden."}
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem" }}>
                  {gefilterteKunden.map((kunde) => {
                    const isSelected = aktiverKunde?.id === kunde.id;
                    return (
                      <div
                        key={kunde.id}
                        style={{
                          padding: "0.85rem",
                          borderRadius: "10px",
                          border: isSelected
                            ? "1.5px solid var(--primary)"
                            : "1px solid var(--border)",
                          background: isSelected
                            ? "rgba(37, 99, 235, 0.04)"
                            : "var(--surface)",
                          display: "flex",
                          flexDirection: "column",
                          gap: "0.6rem",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "flex-start",
                            gap: "0.5rem",
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div
                              style={{
                                fontWeight: 600,
                                fontSize: "0.95rem",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {kunde.name}
                            </div>
                            <a
                              href={kunde.url}
                              target="_blank"
                              rel="noreferrer"
                              style={{
                                fontSize: "0.82rem",
                                display: "block",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {kunde.url}
                            </a>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleKundeLoeschen(kunde)}
                            className="btn btn-danger"
                            style={{ padding: "0.3rem 0.55rem", fontSize: "0.8rem" }}
                            title="Kunden löschen"
                          >
                            Löschen
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleKundeCrawlen(kunde)}
                          disabled={loading}
                          className="btn"
                          style={{ width: "100%", fontSize: "0.85rem", padding: "0.45rem 0.75rem" }}
                        >
                          {loading && isSelected
                            ? "Crawle Website..."
                            : "Website jetzt crawlen"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* RECHTE SPALTE: Crawler & Ergebnisse */}
          <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
            {/* Karte: Manueller Crawler-Start */}
            <section className="card">
              <h2 style={{ margin: "0 0 0.25rem", fontSize: "1.05rem" }}>
                Website-Crawler
              </h2>
              <p style={{ margin: "0 0 1rem", fontSize: "0.85rem", color: "var(--text-muted)" }}>
                Wähle links einen Kunden aus oder starte direkt einen Test-Crawl für eine beliebige URL.
              </p>

              <form
                onSubmit={handleCrawl}
                style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}
              >
                <input
                  type="text"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://example.com"
                  required
                  className="input"
                  style={{ flex: "1", minWidth: "220px" }}
                />
                <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                  <label
                    htmlFor="maxPages"
                    style={{ fontSize: "0.82rem", color: "var(--text-muted)", whiteSpace: "nowrap" }}
                  >
                    Max. Seiten:
                  </label>
                  <input
                    id="maxPages"
                    type="number"
                    min={1}
                    max={50}
                    value={maxPages}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (raw.length > 1 && raw.startsWith("0")) {
                        setMaxPages(raw.replace(/^0+/, ""));
                      } else {
                        setMaxPages(raw);
                      }
                    }}
                    onBlur={() => {
                      const num = Number(maxPages);
                      if (maxPages.trim() === "" || Number.isNaN(num) || num < 1) {
                        setMaxPages("10");
                      } else if (num > 50) {
                        setMaxPages("50");
                      }
                    }}
                    className="input"
                    style={{ width: "76px" }}
                  />
                </div>
                <button type="submit" disabled={loading} className="btn btn-primary">
                  {loading ? "Crawle..." : "Crawler starten"}
                </button>
              </form>

              {error && (
                <div
                  style={{
                    marginTop: "1rem",
                    padding: "0.75rem 0.9rem",
                    borderRadius: "8px",
                    background: "var(--danger-bg)",
                    color: "var(--danger)",
                    fontSize: "0.88rem",
                  }}
                >
                  {error}
                </div>
              )}

              {saveMessage && (
                <div
                  style={{
                    marginTop: "1rem",
                    padding: "0.75rem 0.9rem",
                    borderRadius: "8px",
                    background: "var(--success-bg)",
                    color: "var(--success)",
                    fontSize: "0.88rem",
                  }}
                >
                  {saveMessage}
                </div>
              )}
            </section>

            {/* Karte: Ergebnisse */}
            <section className="card">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "1rem",
                  flexWrap: "wrap",
                  marginBottom: "1rem",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
                  <h2 style={{ margin: 0, fontSize: "1.05rem" }}>Crawl-Ergebnisse</h2>
                  <span className="badge">{seiten.length} Seiten</span>
                  {robotsInfo && <span className="badge">{robotsInfo}</span>}
                  {aktiverKunde && (
                    <span
                      className="badge"
                      style={{
                        background: "rgba(37, 99, 235, 0.12)",
                        color: "var(--primary)",
                      }}
                    >
                      Kunde: {aktiverKunde.name}
                    </span>
                  )}
                </div>

                {aktiverKunde && seiten.length > 0 && (
                  <button
                    type="button"
                    onClick={handleCrawlSpeichern}
                    disabled={savingCrawl}
                    className="btn"
                  >
                    {savingCrawl ? "Speichere..." : "Erneut in crawl_seiten speichern"}
                  </button>
                )}
              </div>

              {loading ? (
                <div
                  style={{
                    padding: "2.5rem 1rem",
                    textAlign: "center",
                    color: "var(--text-muted)",
                    fontSize: "0.95rem",
                  }}
                >
                  Website wird durchsucht, bitte kurz warten...
                </div>
              ) : seiten.length === 0 ? (
                <div
                  style={{
                    padding: "2.5rem 1rem",
                    textAlign: "center",
                    borderRadius: "8px",
                    background: "var(--surface-subtle)",
                    color: "var(--text-muted)",
                    fontSize: "0.9rem",
                  }}
                >
                  Noch keine Ergebnisse vorhanden. Starte oben einen Crawl oder wähle links einen Kunden aus.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
                  {seiten.map((seite, idx) => (
                    <article
                      key={seite.url}
                      style={{
                        border: "1px solid var(--border)",
                        borderRadius: "10px",
                        padding: "1rem",
                        background: "var(--surface-subtle)",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "flex-start",
                          gap: "0.75rem",
                          marginBottom: "0.35rem",
                        }}
                      >
                        <h3 style={{ margin: 0, fontSize: "0.98rem", fontWeight: 600 }}>
                          {idx + 1}. {seite.titel || "Ohne Seitentitel"}
                        </h3>
                        <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                          <span className="badge">{seite.ueberschriften?.length || 0} Überschriften</span>
                          <span className="badge">{seite.linksGefunden} Links</span>
                        </div>
                      </div>

                      <a
                        href={seite.url}
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          fontSize: "0.82rem",
                          display: "inline-block",
                          marginBottom: "0.65rem",
                          wordBreak: "break-all",
                        }}
                      >
                        {seite.url}
                      </a>

                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                          gap: "0.5rem",
                          fontSize: "0.85rem",
                          marginBottom: "0.6rem",
                        }}
                      >
                        <div>
                          <span style={{ color: "var(--text-muted)" }}>H1: </span>
                          <strong>{seite.h1 || "–"}</strong>
                        </div>
                        <div>
                          <span style={{ color: "var(--text-muted)" }}>Meta: </span>
                          <span>{seite.meta_beschreibung || "–"}</span>
                        </div>
                      </div>

                      <p
                        style={{
                          margin: 0,
                          fontSize: "0.84rem",
                          color: "var(--text-muted)",
                          display: "-webkit-box",
                          WebkitLineClamp: 3,
                          WebkitBoxOrient: "vertical",
                          overflow: "hidden",
                        }}
                      >
                        {seite.text || "Kein Fließtext erkannt."}
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
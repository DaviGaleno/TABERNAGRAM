/* eslint-disable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps, @next/next/no-img-element */
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/browser";
import { useSiteAudio } from "@/components/audio/SiteAudioProvider";

type CeremonyResult = {
  category_id: string;
  winner_nominee_ids: string[];
  rankings: { nominee_id: string; name: string; votes: number; percentage: number }[];
  categories: { name: string; kind: string; position: number };
};

export default function CeremonyPage() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const { playEffect } = useSiteAudio();
  const [rows, setRows] = useState<CeremonyResult[]>([]);
  const [winnerPhotos, setWinnerPhotos] = useState<Record<string, string>>({});
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState(false);
  const [phase, setPhase] = useState<"intro" | "category" | "suspense" | "winner">("intro");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [scheduledAt, setScheduledAt] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [now, setNow] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadCeremony() {
      if (!supabase) {
        setError("Configure o Supabase.");
        setLoading(false);
        return;
      }

      const { data: release, error: releaseError } = await supabase
        .from("ceremony_settings")
        .select("released,scheduled_at")
        .eq("id", true)
        .single();
      if (cancelled) return;
      if (releaseError || !release?.released) {
        setError("A cerimônia ainda não foi liberada pela organização.");
        setLoading(false);
        return;
      }

      if (release.scheduled_at && new Date(release.scheduled_at).getTime() > Date.now()) {
        setScheduledAt(release.scheduled_at);
        setLoading(false);
        return;
      }

      setScheduledAt(null);
      const { data, error: resultsError } = await supabase
        .from("results")
        .select("*,categories(name,kind,position)")
        .order("categories(position)");
      if (cancelled) return;
      if (resultsError) {
        setError(resultsError.message);
        setLoading(false);
        return;
      }

      const resultRows = (data || []) as CeremonyResult[];
      const ids = [...new Set(resultRows.flatMap((row) => row.winner_nominee_ids || []))];
      if (ids.length > 0) {
        const { data: nominees, error: nomineeError } = await supabase
          .from("nominees")
          .select("id,photo_url")
          .in("id", ids);
        if (cancelled) return;
        if (nomineeError) {
          setError(nomineeError.message);
          setLoading(false);
          return;
        }
        setWinnerPhotos(Object.fromEntries(
          (nominees || [])
            .filter((nominee) => nominee.photo_url)
            .map((nominee) => [nominee.id, nominee.photo_url as string]),
        ));
      }

      setRows(resultRows);
      setLoading(false);
    }

    void loadCeremony();
    return () => { cancelled = true; };
  }, [supabase, refreshKey]);

  useEffect(() => {
    if (!scheduledAt || rows.length || error) return;
    const remaining = new Date(scheduledAt).getTime() - Date.now();
    if (remaining <= 0) {
      setLoading(true);
      setRefreshKey((key) => key + 1);
      return;
    }

    const timer = window.setTimeout(() => {
      setLoading(true);
      setRefreshKey((key) => key + 1);
    }, remaining + 250);
    return () => window.clearTimeout(timer);
  }, [scheduledAt, rows.length, error]);

  useEffect(() => {
    if (!rows.length) return;
    const isMvp = rows[index]?.categories?.name === "MVP do Ano";
    setPhase("category");
    const suspense = window.setTimeout(() => setPhase("suspense"), isMvp ? 6000 : 4200);
    const reveal = window.setTimeout(() => setPhase("winner"), isMvp ? 11000 : 7200);
    return () => {
      window.clearTimeout(suspense);
      window.clearTimeout(reveal);
    };
  }, [index, rows]);

  useEffect(() => {
    if (phase === "suspense") playEffect("tambor");
    if (phase === "winner") playEffect("palmas");
  }, [phase, index]);

  useEffect(() => {
    if (!rows.length || phase !== "winner") return;
    const next = window.setTimeout(advance, 9000);
    return () => window.clearTimeout(next);
  }, [phase, index, rows]);

  useEffect(() => {
    if (!rows.length || index < rows.length || finished) return;
    setFinished(true);
  }, [index, rows.length, finished]);

  useEffect(() => {
    if (!finished) return;
    const home = window.setTimeout(() => router.replace("/"), 6000);
    return () => window.clearTimeout(home);
  }, [finished, router]);

  function advance() {
    if (index < rows.length - 1) setIndex((value) => value + 1);
    else setFinished(true);
  }

  if (error) {
    return (
      <main className="app-page">
        <header className="inner-nav"><Link href="/" className="brand">TABERNAGRAM</Link></header>
        <div className="panel-wrap"><h1 className="panel-title">Cerimônia</h1><p className="error">{error}</p></div>
      </main>
    );
  }

  if (loading) {
    return <main className="ceremony"><div className="ceremony-content"><h2>Preparando a cerimônia…</h2></div></main>;
  }

  if (scheduledAt && !rows.length) {
    const remaining = Math.max(0, new Date(scheduledAt).getTime() - now);
    const days = Math.floor(remaining / 86400000);
    const hours = Math.floor(remaining / 3600000) % 24;
    const minutes = Math.floor(remaining / 60000) % 60;
    const seconds = Math.floor(remaining / 1000) % 60;
    return (
      <main className="ceremony">
        <div className="ceremony-content ceremony-finale">
          <p className="eyebrow">TABERNAGRAM · cerimônia</p>
          <h2>Os envelopes serão abertos em</h2>
          <p className="ceremony-countdown">
            {days}d {hours}h {minutes}m {seconds}s
          </p>
          <p>Hoje, às 17h30 · horário de Brasília</p>
          <Link className="gold-button" href="/">Voltar ao início</Link>
        </div>
      </main>
    );
  }

  if (!rows.length) {
    return <main className="ceremony"><div className="ceremony-content"><h2>A cerimônia aguarda os resultados</h2></div></main>;
  }

  if (finished || index >= rows.length) {
    return (
      <main className="ceremony">
        <div className="ceremony-content ceremony-finale">
          <p className="eyebrow">TABERNAGRAM · primeira edição</p>
          <h2>Obrigado por votar</h2>
          <p>Sua participação fez parte desta noite inesquecível.</p>
          <p>Voltando ao início em alguns segundos…</p>
          <Link className="gold-button" href="/">Voltar agora</Link>
        </div>
      </main>
    );
  }

  const row = rows[index];
  const winners = (row.rankings || []).filter((candidate) =>
    row.winner_nominee_ids?.includes(candidate.nominee_id),
  );
  const winnerWithPhoto = row.categories?.kind === "individual"
    ? winners.find((winner) => winnerPhotos[winner.nominee_id])
    : undefined;
  const curtainsClosed = phase === "suspense";
  const isMvp = row.categories?.name === "MVP do Ano";

  return (
    <main className={`ceremony ceremony-stage ${curtainsClosed ? "curtains-closed" : "curtains-open"} ${isMvp ? "ceremony-mvp" : ""}`}>
      <div className="ceremony-curtain ceremony-curtain-left" aria-hidden="true" />
      <div className="ceremony-curtain ceremony-curtain-right" aria-hidden="true" />
      {phase === "suspense" && (
        <div className="suspense-message">
          <p className="eyebrow">{isMvp ? "o grande prêmio da noite" : "e o prêmio vai para…"}</p>
          <h2>{row.categories?.name}</h2>
        </div>
      )}
      <div className="ceremony-content">
        {phase === "category" && (
          <>
            <p className="eyebrow">categoria {index + 1} de {rows.length}</p>
            <h2>{row.categories?.name}</h2>
            <div className={`ceremony-nominees ${row.categories?.kind === "custom" ? "custom-nominees" : ""}`}>
              {(row.rankings || []).map((candidate, candidateIndex) => (
                <span
                  className="ceremony-candidate"
                  key={candidate.nominee_id}
                  style={{ animationDelay: `${candidateIndex * 0.14}s` }}
                >
                  {candidate.name}
                </span>
              ))}
            </div>
          </>
        )}
        {phase === "winner" && (
          <div className="winner-reveal">
            <p className="eyebrow">{isMvp ? "o grande vencedor da noite" : "e o vencedor é"}</p>
            {winnerWithPhoto && (
              <img
                className="winner-photo"
                src={winnerPhotos[winnerWithPhoto.nominee_id]}
                alt={`Foto de ${winnerWithPhoto.name}`}
              />
            )}
            <h2>{winners.map((winner) => winner.name).join(" & ") || "Sem votos"}</h2>
            {winners[0] && <p>{winners[0].votes} votos · {winners[0].percentage}%</p>}
            <button className="primary" onClick={advance}>
              Próxima categoria
            </button>
          </div>
        )}
      </div>
    </main>
  );
}

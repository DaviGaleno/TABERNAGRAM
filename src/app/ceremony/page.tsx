/* eslint-disable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps, @next/next/no-img-element */
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/browser";

type CeremonyResult = {
  category_id: string;
  winner_nominee_ids: string[];
  rankings: { nominee_id: string; name: string; votes: number; percentage: number }[];
  categories: { name: string; kind: string; position: number };
};

function createNoiseBuffer(context: AudioContext, duration: number) {
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < channel.length; i++) channel[i] = Math.random() * 2 - 1;
  return buffer;
}

export default function CeremonyPage() {
  const router = useRouter();
  const supabase = createClient();
  const audioContext = useRef<AudioContext | null>(null);
  const masterGain = useRef<GainNode | null>(null);
  const noiseBuffer = useRef<AudioBuffer | null>(null);
  const soundEnabledRef = useRef(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [volume, setVolume] = useState(0.65);
  const [rows, setRows] = useState<CeremonyResult[]>([]);
  const [winnerPhotos, setWinnerPhotos] = useState<Record<string, string>>({});
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<"intro" | "category" | "suspense" | "winner">("intro");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  function toggleSound() {
    let context = audioContext.current;
    if (!context) {
      context = new window.AudioContext();
      const gain = context.createGain();
      gain.gain.value = 0;
      gain.connect(context.destination);
      audioContext.current = context;
      masterGain.current = gain;
      noiseBuffer.current = createNoiseBuffer(context, 0.08);
    }

    const enabled = !soundEnabledRef.current;
    soundEnabledRef.current = enabled;
    setSoundEnabled(enabled);
    masterGain.current?.gain.setTargetAtTime(enabled ? volume : 0, context.currentTime, 0.05);
    if (enabled) void context.resume();
  }

  function playDrumRoll() {
    const context = audioContext.current;
    const output = masterGain.current;
    const noise = noiseBuffer.current;
    if (!soundEnabledRef.current || !context || !output || !noise) return;

    let offset = 0;
    for (let hit = 0; hit < 27; hit++) {
      const at = context.currentTime + 0.04 + offset;
      const step = 0.2 - hit * 0.0045;
      const drum = context.createOscillator();
      const drumGain = context.createGain();
      drum.type = "sine";
      drum.frequency.setValueAtTime(95, at);
      drum.frequency.exponentialRampToValueAtTime(48, at + 0.11);
      drumGain.gain.setValueAtTime(0.0001, at);
      drumGain.gain.exponentialRampToValueAtTime(0.24, at + 0.008);
      drumGain.gain.exponentialRampToValueAtTime(0.0001, at + 0.14);
      drum.connect(drumGain);
      drumGain.connect(output);
      drum.start(at);
      drum.stop(at + 0.15);

      const rattle = context.createBufferSource();
      const filter = context.createBiquadFilter();
      const rattleGain = context.createGain();
      rattle.buffer = noise;
      filter.type = "bandpass";
      filter.frequency.value = 1700;
      filter.Q.value = 0.8;
      rattleGain.gain.setValueAtTime(0.0001, at);
      rattleGain.gain.exponentialRampToValueAtTime(0.13, at + 0.006);
      rattleGain.gain.exponentialRampToValueAtTime(0.0001, at + 0.055);
      rattle.connect(filter);
      filter.connect(rattleGain);
      rattleGain.connect(output);
      rattle.start(at);
      rattle.stop(at + 0.06);
      offset += step;
    }
  }

  function playApplause() {
    const context = audioContext.current;
    const output = masterGain.current;
    const noise = noiseBuffer.current;
    if (!soundEnabledRef.current || !context || !output || !noise) return;

    const start = context.currentTime + 0.06;
    for (let clap = 0; clap < 105; clap++) {
      const at = start + Math.random() * 3.4;
      const source = context.createBufferSource();
      const filter = context.createBiquadFilter();
      const envelope = context.createGain();
      source.buffer = noise;
      filter.type = "bandpass";
      filter.frequency.value = 850 + Math.random() * 2200;
      filter.Q.value = 0.7;
      envelope.gain.setValueAtTime(0.0001, at);
      envelope.gain.exponentialRampToValueAtTime(0.18 + Math.random() * 0.22, at + 0.004);
      envelope.gain.exponentialRampToValueAtTime(0.0001, at + 0.045 + Math.random() * 0.04);
      source.connect(filter);
      filter.connect(envelope);
      envelope.connect(output);
      source.start(at);
      source.stop(at + 0.09);
    }
  }

  useEffect(() => {
    if (masterGain.current && audioContext.current) {
      masterGain.current.gain.setTargetAtTime(
        soundEnabled ? volume : 0,
        audioContext.current.currentTime,
        0.05,
      );
    }
  }, [soundEnabled, volume]);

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
        .select("released")
        .eq("id", true)
        .single();
      if (cancelled) return;
      if (releaseError || !release?.released) {
        setError("A cerimônia ainda não foi liberada pela organização.");
        setLoading(false);
        return;
      }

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
  }, [supabase]);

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
    if (phase === "suspense") playDrumRoll();
    if (phase === "winner") playApplause();
  }, [phase, index]);

  useEffect(() => {
    if (!rows.length || phase !== "winner") return;
    const next = window.setTimeout(advance, 9000);
    return () => window.clearTimeout(next);
  }, [phase, index, rows]);

  useEffect(() => {
    if (!rows.length || index < rows.length) return;
    const home = window.setTimeout(() => router.replace("/"), 6000);
    return () => window.clearTimeout(home);
  }, [index, rows.length, router]);

  function advance() {
    if (index < rows.length - 1) setIndex((value) => value + 1);
    else setIndex(rows.length);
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

  if (!rows.length) {
    return <main className="ceremony"><div className="ceremony-content"><h2>A cerimônia aguarda os resultados</h2></div></main>;
  }

  if (index >= rows.length) {
    return (
      <main className="ceremony">
        <div className="ceremony-controls">
          <button className="sound-toggle" onClick={toggleSound}>{soundEnabled ? "Som ativado" : "Ativar som"}</button>
        </div>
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
      <div className="ceremony-controls">
        <button className="sound-toggle" onClick={toggleSound} aria-pressed={soundEnabled}>
          {soundEnabled ? "Som ativado" : "Ativar som"}
        </button>
        <label className="volume-control">
          Volume
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={volume}
            onChange={(event) => setVolume(Number(event.target.value))}
            aria-label="Volume dos efeitos sonoros"
          />
        </label>
      </div>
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
              {index === rows.length - 1 ? "Encerrar cerimônia" : "Próxima categoria"}
            </button>
          </div>
        )}
      </div>
    </main>
  );
}

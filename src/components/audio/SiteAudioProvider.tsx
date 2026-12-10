"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

type SoundEffect = "tambor" | "palmas";
type SiteAudio = {
  playEffect: (effect: SoundEffect) => void;
};

const SiteAudioContext = createContext<SiteAudio | null>(null);

export function useSiteAudio() {
  const audio = useContext(SiteAudioContext);
  if (!audio) throw new Error("useSiteAudio precisa estar dentro de SiteAudioProvider.");
  return audio;
}

export function SiteAudioProvider({ children }: { children: ReactNode }) {
  const musicRef = useRef<HTMLAudioElement>(null);
  const drumRef = useRef<HTMLAudioElement>(null);
  const applauseRef = useRef<HTMLAudioElement>(null);
  const enabledRef = useRef(false);
  const [enabled, setEnabled] = useState(false);
  const [volume, setVolume] = useState(0.35);
  const [error, setError] = useState("");

  useEffect(() => {
    for (const audio of [musicRef.current, drumRef.current, applauseRef.current]) {
      if (audio) audio.volume = volume;
    }
  }, [volume]);

  function toggleAudio() {
    const music = musicRef.current;
    if (!music) {
      setError("A música ainda está carregando. Tente novamente.");
      return;
    }

    if (enabledRef.current) {
      enabledRef.current = false;
      setEnabled(false);
      music.pause();
      drumRef.current?.pause();
      applauseRef.current?.pause();
      return;
    }

    void music.play().then(() => {
      enabledRef.current = true;
      setEnabled(true);
      setError("");
    }).catch((playError: unknown) => {
      setError(
        playError instanceof Error
          ? `Não foi possível iniciar o áudio: ${playError.message}`
          : "Não foi possível iniciar o áudio. Tente novamente.",
      );
    });
  }

  function playEffect(effect: SoundEffect) {
    if (!enabledRef.current) return;
    const audio = effect === "tambor" ? drumRef.current : applauseRef.current;
    if (!audio) {
      setError("Um efeito sonoro não foi carregado.");
      return;
    }

    audio.currentTime = 0;
    void audio.play().catch((playError: unknown) => {
      setError(
        playError instanceof Error
          ? `Não foi possível tocar o efeito: ${playError.message}`
          : "Não foi possível tocar o efeito sonoro.",
      );
    });
  }

  return (
    <SiteAudioContext.Provider value={{ playEffect }}>
      {children}
      <audio ref={musicRef} src="/sounds/musica.mp3" loop preload="auto" />
      <audio ref={drumRef} src="/sounds/tambor.mp3" preload="auto" />
      <audio ref={applauseRef} src="/sounds/palmas.mp3" preload="auto" />
      <div className="site-audio-controls">
        <button
          className="sound-toggle"
          type="button"
          onClick={toggleAudio}
          aria-pressed={enabled}
        >
          {enabled ? "Silenciar áudio" : "Ativar música"}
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
            aria-label="Volume da música e dos efeitos"
          />
        </label>
        {error && <span className="audio-error" role="status">{error}</span>}
      </div>
    </SiteAudioContext.Provider>
  );
}

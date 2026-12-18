"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Subtitles,
  Volume2,
  VolumeX,
} from "lucide-react";

type VideoId = "sequestre" | "client" | "copilot";

interface VideoChapter {
  timeSec: number;
  labelFr: string;
  labelEn: string;
}

interface PromoVideoItem {
  id: VideoId;
  slug: string;
  indexLabel: string;
  durationSec: number;
  durationLabel: string;
  tagFr: string;
  tagEn: string;
  titleFr: string;
  titleEn: string;
  summaryFr: string;
  summaryEn: string;
  badgeFr?: string;
  badgeEn?: string;
  chapters: readonly VideoChapter[];
}

const PROMO_VIDEOS: readonly [PromoVideoItem, ...PromoVideoItem[]] = [
  {
    id: "sequestre",
    slug: "tango-sequestre-workflow",
    indexLabel: "01",
    durationSec: 30,
    durationLabel: "0:30",
    tagFr: "01 · Cycle complet",
    tagEn: "01 · End-to-End Flow",
    titleFr: "Le cycle Tango Séquestre en 4 étapes",
    titleEn: "How Tango Séquestre works in 4 steps",
    summaryFr:
      "Accord v1 scellé en SHA-256, acompte de 30 % via PSP agréé UE, grand livre à partie double et libération par jalon.",
    summaryEn:
      "SHA-256 sealed v1 scope, 30% acompte via an EU-licensed PSP, live double-entry ledger, and milestone release.",
    chapters: [
      { timeSec: 0, labelFr: "Intro", labelEn: "Intro" },
      { timeSec: 4.3, labelFr: "Accord v1", labelEn: "Scope v1" },
      { timeSec: 10.4, labelFr: "Acompte 30 %", labelEn: "Fund 30%" },
      { timeSec: 17.3, labelFr: "Livrable", labelEn: "Deliver" },
      { timeSec: 23.0, labelFr: "Libération", labelEn: "Release" },
    ],
  },
  {
    id: "client",
    slug: "tango-client-protection",
    indexLabel: "02",
    durationSec: 26,
    durationLabel: "0:26",
    tagFr: "02 · Côté client & litiges",
    tagEn: "02 · Client & Protection",
    titleFr: "Portail invité, versionnement et médiation",
    titleEn: "Guest portal, versioning & mediation",
    summaryFr:
      "Acceptation sans création de compte (/s/token), avenants v1 → v2, arbitrage 100 % humain et frais dégressifs.",
    summaryEn:
      "Zero-signup acceptance (/s/token), immutable v1 → v2 updates, human-only dispute review, and declining fees.",
    chapters: [
      { timeSec: 0, labelFr: "Intro", labelEn: "Intro" },
      { timeSec: 3.6, labelFr: "Portail invité", labelEn: "Guest portal" },
      { timeSec: 10.2, labelFr: "Version v1 → v2", labelEn: "v1 → v2 diff" },
      { timeSec: 15.6, labelFr: "Médiation", labelEn: "Mediation" },
      { timeSec: 21.6, labelFr: "Tarifs", labelEn: "Fee tiers" },
    ],
  },
  {
    id: "copilot",
    slug: "tango-copilot-salaire",
    indexLabel: "03",
    durationSec: 26,
    durationLabel: "0:26",
    tagFr: "03 · Copilot IA & Salaire",
    tagEn: "03 · Copilot AI & Salaire",
    titleFr: "Contract Radar, relances et vision Salaire",
    titleEn: "Contract Radar, reminders & Salaire",
    summaryFr:
      "Analyse consultative des clauses risquées, brief converti en jalons, relances validées et aperçu Tango Salaire.",
    summaryEn:
      "Advisory clause triage, brief-to-milestone drafting, human-gated reminders, and upcoming Tango Salaire.",
    badgeFr: "Inclut aperçu feuille de route",
    badgeEn: "Includes roadmap preview",
    chapters: [
      { timeSec: 0, labelFr: "Intro", labelEn: "Intro" },
      { timeSec: 3.6, labelFr: "Contract Radar", labelEn: "Contract Radar" },
      { timeSec: 10.6, labelFr: "Brief → Jalons", labelEn: "Brief → Scope" },
      { timeSec: 15.6, labelFr: "Relances", labelEn: "Reminders" },
      { timeSec: 19.9, labelFr: "Salaire (À venir)", labelEn: "Salaire (Roadmap)" },
    ],
  },
];

function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function VideoShowcaseSection({ locale }: { locale: "fr" | "en" }) {
  const isFr = locale === "fr";
  const [activeId, setActiveId] = useState<VideoId>("sequestre");
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [isEnded, setIsEnded] = useState(false);
  const [muted, setMuted] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState<number>(PROMO_VIDEOS[0].durationSec);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const pendingPlayRef = useRef(false);

  const active =
    PROMO_VIDEOS.find((item) => item.id === activeId) ?? PROMO_VIDEOS[0];

  const videoSrc = `/videos/${active.slug}-${locale}.mp4`;
  const posterSrc = `/videos/${active.slug}-${locale}.jpg`;
  const vttSrc = `/videos/${active.slug}-${locale}.vtt`;

  // Sync WebVTT caption visibility whenever captionsOn, video, or locale changes
  useEffect(() => {
    const el = videoRef.current;
    if (!el || !el.textTracks) return;
    for (let i = 0; i < el.textTracks.length; i += 1) {
      const track = el.textTracks[i];
      if (track) {
        track.mode = captionsOn ? "showing" : "hidden";
      }
    }
  }, [captionsOn, activeId, locale]);

  // Trigger deferred playback when the user clicks a different playlist video
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    setCurrentTime(0);
    setDuration(active.durationSec);
    setIsEnded(false);

    if (pendingPlayRef.current) {
      pendingPlayRef.current = false;
      setHasStarted(true);
      const promise = el.play();
      if (promise) {
        promise.catch(() => {
          setIsPlaying(false);
        });
      }
    } else {
      setIsPlaying(false);
      setHasStarted(false);
    }
  }, [activeId, locale, active.durationSec]);

  const togglePlay = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused || el.ended) {
      if (el.ended) {
        el.currentTime = 0;
        setCurrentTime(0);
        setIsEnded(false);
      }
      setHasStarted(true);
      const promise = el.play();
      if (promise) {
        promise.catch(() => {
          setIsPlaying(false);
        });
      }
    } else {
      el.pause();
    }
  }, []);

  const seekTo = useCallback(
    (targetSec: number, autoPlay = false) => {
      const el = videoRef.current;
      if (!el) return;
      const maxDur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : duration;
      const clamped = Math.max(0, Math.min(maxDur, targetSec));
      el.currentTime = clamped;
      setCurrentTime(clamped);
      setIsEnded(false);
      if (autoPlay && el.paused) {
        setHasStarted(true);
        const promise = el.play();
        if (promise) {
          promise.catch(() => {
            setIsPlaying(false);
          });
        }
      }
    },
    [duration]
  );

  const handleSelectVideo = (id: VideoId) => {
    if (id === activeId) {
      togglePlay();
      return;
    }
    pendingPlayRef.current = true;
    setActiveId(id);
  };

  const handleScrubPointer = (event: React.MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    seekTo(ratio * duration, hasStarted);
  };

  const handleSliderKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      seekTo(currentTime + 3);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      seekTo(currentTime - 3);
    } else if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      togglePlay();
    }
  };

  const handleFullscreen = () => {
    const target = frameRef.current ?? videoRef.current;
    if (!target) return;
    try {
      if (document.fullscreenElement) {
        void document.exitFullscreen();
      } else if (target.requestFullscreen) {
        void target.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen denial on restricted browsers
    }
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  let activeChapterIdx = 0;
  for (let i = 0; i < active.chapters.length; i += 1) {
    const ch = active.chapters[i];
    if (ch && currentTime + 0.15 >= ch.timeSec) {
      activeChapterIdx = i;
    }
  }
  const activeChapter = active.chapters[activeChapterIdx] ?? active.chapters[0];

  return (
    <div data-testid="video-showcase-section" className="space-y-8">
      {/* Section Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl space-y-2">
          <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D] inline-flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#E85D3D]" />
            {isFr
              ? "Démos produit · 3 aperçus vidéo (moins de 90 s)"
              : "Product Demos · 3 Short Walkthroughs (Under 90s Total)"}
          </span>
          <h2 className="font-editorial text-3xl sm:text-5xl text-[#1F2440]">
            {isFr
              ? "Découvrez Tango en action, de l'accord à la libération"
              : "Watch Tango in action, from sealed scope to payout"}
          </h2>
          <p className="text-sm sm:text-base text-[#1F2440]/80 leading-relaxed">
            {isFr
              ? "Trois courtes vidéos pour visualiser le cycle complet du séquestre, l'expérience client sans création de compte et le Copilote IA sous contrôle humain."
              : "Three short walkthroughs covering the full milestone séquestre lifecycle, the passwordless guest client portal, and human-gated Copilot AI."}
          </p>
        </div>

        <Link
          href={isFr ? "/sandbox" : "/en/sandbox"}
          className="tango-btn-press shrink-0 px-4 py-2.5 border border-[#1F2440]/25 bg-white hover:bg-[#1F2440] hover:text-[#FAF6F0] text-[#1F2440] text-xs font-mono uppercase tracking-wider rounded-2xl transition-colors"
        >
          {isFr ? "Ouvrir le Sandbox interactif →" : "Open Interactive Sandbox →"}
        </Link>
      </div>

      {/* Main Cinema Stage */}
      <div
        ref={frameRef}
        className="bg-[#14182D] border border-[#1F2440]/25 rounded-2xl overflow-hidden shadow-[0_18px_44px_-16px_rgba(31,36,64,0.34)] flex flex-col"
      >
        {/* 16:9 Video Viewport */}
        <div className="relative aspect-video w-full bg-[#14182D] group">
          <video
            key={`${active.id}-${locale}`}
            ref={videoRef}
            data-testid="video-showcase-player"
            className="w-full h-full object-contain block cursor-pointer"
            poster={posterSrc}
            playsInline
            preload="metadata"
            muted={muted}
            onClick={togglePlay}
            onPlay={() => {
              setIsPlaying(true);
              setIsEnded(false);
            }}
            onPause={() => setIsPlaying(false)}
            onEnded={() => {
              setIsPlaying(false);
              setIsEnded(true);
            }}
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              if (Number.isFinite(d) && d > 0) setDuration(d);
              const tracks = e.currentTarget.textTracks;
              for (let i = 0; i < tracks.length; i += 1) {
                const tr = tracks[i];
                if (tr) tr.mode = captionsOn ? "showing" : "hidden";
              }
            }}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            aria-label={isFr ? active.titleFr : active.titleEn}
          >
            <source src={videoSrc} type="video/mp4" />
            <track
              kind="captions"
              src={vttSrc}
              srcLang={locale}
              label={isFr ? "Français" : "English"}
              default={captionsOn}
            />
          </video>

          {/* Subtle Optional Roadmap Badge */}
          {active.badgeFr && !isPlaying ? (
            <div className="pointer-events-none absolute top-3 right-3 sm:top-4 sm:right-4 px-2.5 py-1 bg-[#1F2440]/90 border border-[#F2B880]/45 text-[#F2B880] font-mono text-[11px] uppercase tracking-wider rounded-2xl backdrop-blur-sm">
              {isFr ? active.badgeFr : active.badgeEn}
            </div>
          ) : null}

          {/* Centered Play / Replay Overlay (shown before play or on end) */}
          {!isPlaying && (!hasStarted || isEnded) ? (
            <button
              type="button"
              data-testid="video-play-overlay"
              onClick={togglePlay}
              aria-label={
                isEnded
                  ? isFr
                    ? `Revoir : ${active.titleFr}`
                    : `Replay: ${active.titleEn}`
                  : isFr
                    ? `Lire la vidéo : ${active.titleFr}`
                    : `Play video: ${active.titleEn}`
              }
              className="absolute inset-0 flex items-center justify-center bg-[#14182D]/20 hover:bg-[#14182D]/10 transition-colors focus-visible:outline-offset-[-4px]"
            >
              <span className="flex items-center gap-3 px-6 py-3.5 sm:px-7 sm:py-4 bg-[#E85D3D] hover:bg-[#d14c2d] text-[#FAF6F0] rounded-2xl shadow-[0_14px_34px_rgba(20,24,45,0.48)] border border-[#FAF6F0]/25 transition-transform group-hover:scale-[1.03]">
                {isEnded ? (
                  <RotateCcw className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <Play className="w-5 h-5 fill-current" aria-hidden="true" />
                )}
                <span className="font-mono text-xs sm:text-sm uppercase tracking-wider font-semibold">
                  {isEnded
                    ? isFr
                      ? "Revoir la démo"
                      : "Replay demo"
                    : isFr
                      ? `Lancer la démo · ${active.durationLabel}`
                      : `Play demo · ${active.durationLabel}`}
                </span>
              </span>
            </button>
          ) : null}
        </div>

        {/* Custom Dark Editorial Control Bar */}
        <div className="bg-[#1F2440] text-[#FAF6F0] border-t border-[#6B7290]/35 px-3.5 sm:px-5 py-3 flex items-center gap-3 sm:gap-4">
          <button
            type="button"
            data-testid="video-toggle-play"
            onClick={togglePlay}
            aria-label={
              isPlaying
                ? isFr
                  ? "Mettre en pause"
                  : "Pause video"
                : isFr
                  ? "Lire"
                  : "Play video"
            }
            className="w-8 h-8 flex items-center justify-center rounded-2xl bg-[#E85D3D] hover:bg-[#d14c2d] text-[#FAF6F0] shrink-0 transition-colors"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
            ) : isEnded ? (
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" aria-hidden="true" />
            )}
          </button>

          <span className="font-mono tabular-nums text-[11px] sm:text-xs text-[#FAF6F0]/90 shrink-0">
            {formatClock(currentTime)} / {formatClock(duration)}
          </span>

          {/* Interactive Scrub Bar with Chapter Ticks */}
          <div
            role="slider"
            tabIndex={0}
            aria-label={isFr ? "Progression de la vidéo" : "Video progress"}
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(currentTime)}
            onClick={handleScrubPointer}
            onKeyDown={handleSliderKeyDown}
            className="relative flex-1 h-7 flex items-center cursor-pointer group/bar"
          >
            <div className="relative w-full h-1.5 bg-[#FAF6F0]/20 rounded-full overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 bg-[#E85D3D] transition-[width] duration-100"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            {active.chapters.slice(1).map((ch) => {
              const leftPct = duration > 0 ? (ch.timeSec / duration) * 100 : 0;
              return (
                <span
                  key={ch.timeSec}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 -translate-y-1/2 w-[2px] h-2.5 bg-[#14182D]/90"
                  style={{ left: `${leftPct}%` }}
                />
              );
            })}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-[#FAF6F0] border-2 border-[#E85D3D] shadow-sm opacity-90 group-hover/bar:scale-125 transition-transform"
              style={{ left: `${progressPct}%` }}
            />
          </div>

          {activeChapter ? (
            <span className="hidden md:inline-block font-mono text-[11px] text-[#F2B880] truncate max-w-[160px] shrink-0">
              {isFr ? activeChapter.labelFr : activeChapter.labelEn}
            </span>
          ) : null}

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="video-toggle-mute"
              onClick={() => setMuted((prev) => !prev)}
              aria-pressed={muted}
              aria-label={
                muted
                  ? isFr
                    ? "Activer le son"
                    : "Unmute audio"
                  : isFr
                    ? "Couper le son"
                    : "Mute audio"
              }
              className="w-8 h-8 flex items-center justify-center rounded-2xl border border-[#6B7290]/40 hover:bg-[#FAF6F0]/10 text-[#FAF6F0] transition-colors"
            >
              {muted ? (
                <VolumeX className="w-4 h-4 text-[#A8ADC4]" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              data-testid="video-toggle-captions"
              onClick={() => setCaptionsOn((prev) => !prev)}
              aria-pressed={captionsOn}
              aria-label={
                isFr ? "Afficher les sous-titres" : "Toggle captions"
              }
              title={isFr ? "Sous-titres" : "Captions"}
              className={`h-8 px-2 flex items-center gap-1 rounded-2xl border font-mono text-[10.5px] uppercase transition-colors ${
                captionsOn
                  ? "bg-[#F2B880] border-[#F2B880] text-[#1F2440] font-bold"
                  : "border-[#6B7290]/40 hover:bg-[#FAF6F0]/10 text-[#FAF6F0]"
              }`}
            >
              <Subtitles className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">CC</span>
            </button>

            <button
              type="button"
              onClick={handleFullscreen}
              aria-label={isFr ? "Plein écran" : "Fullscreen"}
              className="w-8 h-8 flex items-center justify-center rounded-2xl border border-[#6B7290]/40 hover:bg-[#FAF6F0]/10 text-[#FAF6F0] transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Chapter Quick-Jump Strip */}
        <div className="bg-[#171B31] border-t border-[#6B7290]/25 px-3.5 sm:px-5 py-2.5 flex items-center gap-2 overflow-x-auto">
          <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#A8ADC4] shrink-0 mr-1">
            {isFr ? "Chapitres :" : "Chapters:"}
          </span>
          {active.chapters.map((ch, idx) => {
            const isCurrent = idx === activeChapterIdx;
            return (
              <button
                key={ch.timeSec}
                type="button"
                onClick={() => seekTo(ch.timeSec, true)}
                className={`px-2.5 py-1 rounded-2xl font-mono text-[11px] whitespace-nowrap transition-colors border ${
                  isCurrent
                    ? "bg-[#FAF6F0]/15 border-[#F2B880]/60 text-[#F2B880]"
                    : "border-transparent text-[#A8ADC4] hover:text-[#FAF6F0] hover:bg-[#FAF6F0]/10"
                }`}
              >
                <span className="opacity-70 mr-1.5">{formatClock(ch.timeSec)}</span>
                {isFr ? ch.labelFr : ch.labelEn}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3-Card Video Playlist Selector */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
        {PROMO_VIDEOS.map((video) => {
          const isSelected = video.id === active.id;
          const thumbSrc = `/videos/${video.slug}-${locale}.jpg`;
          return (
            <button
              key={video.id}
              type="button"
              data-testid={`video-card-${video.id}`}
              aria-pressed={isSelected}
              onClick={() => handleSelectVideo(video.id)}
              className={`group text-left rounded-2xl overflow-hidden transition-all flex flex-col border ${
                isSelected
                  ? "bg-white border-[#E85D3D] ring-1 ring-[#E85D3D]/40 shadow-[0_10px_26px_-12px_rgba(31,36,64,0.2)]"
                  : "bg-white/80 border-[#1F2440]/20 hover:border-[#1F2440]/40 hover:bg-white"
              }`}
            >
              <div className="relative aspect-video w-full bg-[#1F2440] overflow-hidden border-b border-[#1F2440]/15">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={thumbSrc}
                  alt={isFr ? video.titleFr : video.titleEn}
                  loading={isSelected ? "eager" : "lazy"}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
                <div className="absolute inset-0 bg-[#14182D]/10 group-hover:bg-[#14182D]/0 transition-colors" />
                {isSelected ? (
                  <span className="absolute bottom-2 left-2 px-2 py-0.5 bg-[#E85D3D] text-[#FAF6F0] font-mono text-[10px] font-bold uppercase tracking-wider rounded-2xl inline-flex items-center gap-1 shadow-sm">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#FAF6F0]" />
                    {isPlaying
                      ? isFr
                        ? "En lecture"
                        : "Playing"
                      : isFr
                        ? "Sélectionnée"
                        : "Selected"}
                  </span>
                ) : (
                  <span className="absolute bottom-2 left-2 w-7 h-7 rounded-2xl bg-[#1F2440]/90 text-[#FAF6F0] flex items-center justify-center border border-[#FAF6F0]/25 shadow-sm">
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" aria-hidden="true" />
                  </span>
                )}
                <span className="absolute bottom-2 right-2 px-1.5 py-0.5 bg-[#14182D]/90 text-[#FAF6F0] font-mono tabular-nums text-[10.5px] rounded-2xl shadow-sm">
                  {video.durationLabel}
                </span>
              </div>

              <div className="p-4 sm:p-5 space-y-1.5 flex-1 flex flex-col">
                <span
                  className={`font-mono text-[11px] uppercase tracking-wider font-semibold ${
                    isSelected ? "text-[#E85D3D]" : "text-[#6B7290]"
                  }`}
                >
                  {isFr ? video.tagFr : video.tagEn}
                </span>
                <h3 className="font-editorial text-xl sm:text-2xl text-[#1F2440] leading-snug">
                  {isFr ? video.titleFr : video.titleEn}
                </h3>
                <p className="text-xs text-[#1F2440]/75 leading-relaxed">
                  {isFr ? video.summaryFr : video.summaryEn}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

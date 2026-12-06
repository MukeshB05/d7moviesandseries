'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import { MediaActions } from './MediaActions';
import { CircularRating } from './CircularRating';
import { WatchProvidersSection } from './WatchProvidersSection';
import { WatchProviderCountry } from '@/types/tmdb';
import tmdbData from '../../../tmdb.json';
import { site_name } from '../../../config.js';

interface Server {
  name: string;
  label: string;
  imdbSupported: boolean;
  tmdbSupported: boolean;
  moviePattern: string;
  tvPattern: string;
  active?: boolean;
}

interface Season {
  id: number;
  name: string;
  season_number: number;
  episode_count: number;
}

interface EpisodeInfo {
  id: number;
  episode_number: number;
  season_number: number;
  name: string;
  overview: string;
  vote_average: number;
  air_date: string | null;
  still_path: string | null;
  runtime: number | null;
}

interface StreamingSectionProps {
  mediaId: number;
  mediaType: 'movie' | 'tv';
  title: string;
  overview: string;
  voteAverage: number;
  genres: { id: number; name: string }[];
  posterPath: string | null;
  backdropPath: string | null;
  imdbId?: string | null;
  seasons?: Season[];
  watchProviders?: WatchProviderCountry | null;
  // Optional extras (accepted so newer pages still compile)
  runtime?: number;
  initialEpisodes?: EpisodeInfo[];
  releaseDate?: string;
  firstAirDate?: string;
  status?: string;
  isReleased?: boolean;
}

const FALLBACK_SERVER: Server = {
  name: 'none',
  label: 'No server',
  imdbSupported: false,
  tmdbSupported: false,
  moviePattern: '',
  tvPattern: '',
};

function formatMinutes(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function formatAirDate(date: string): string {
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function StreamingSection({
  mediaId,
  mediaType,
  title,
  overview,
  voteAverage,
  genres,
  posterPath,
  backdropPath,
  imdbId,
  seasons = [],
  watchProviders = null,
  initialEpisodes = [],
  isReleased: propIsReleased,
}: StreamingSectionProps) {
  const canPlay = propIsReleased !== false;

  const [isPlaying, setIsPlaying] = useState(false);
  const [autoNext, setAutoNext] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const playerContainerRef = useRef<HTMLDivElement>(null);
  const playerWrapperRef = useRef<HTMLDivElement>(null);
  const playerIframeRef = useRef<HTMLIFrameElement>(null);

  // Filter servers based on active status and media type support
  const servers = useMemo(
    () =>
      (tmdbData.servers as Server[]).filter(
        (server) =>
          server.active === true &&
          (mediaType === 'movie' ? !!server.moviePattern : !!server.tvPattern)
      ),
    [mediaType]
  );

  // Default to "Main 1" server, or fallback to the first available
  const defaultServer = useMemo<Server>(
    () => servers.find((s) => s.label === 'Main 1') || servers[0] || FALLBACK_SERVER,
    [servers]
  );

  const [activeServer, setActiveServer] = useState<Server>(defaultServer);

  // Filter seasons to only include valid ones (season_number > 0)
  const validSeasons = useMemo(
    () => seasons.filter((s) => s && s.season_number > 0),
    [seasons]
  );

  const [selectedSeason, setSelectedSeason] = useState<number>(
    () => validSeasons[0]?.season_number || 1
  );
  const [selectedEpisode, setSelectedEpisode] = useState<number>(1);

  const currentSeasonDetails =
    validSeasons.find((s) => s.season_number === selectedSeason) || validSeasons[0];

  // Restore preferred server once
  useEffect(() => {
    try {
      const savedServerName = localStorage.getItem(`${site_name}-preferred-server`);
      if (savedServerName) {
        const savedServer = servers.find((s) => s.name === savedServerName);
        if (savedServer) setActiveServer(savedServer);
      }
    } catch (e) {
      console.error('Failed to load preferred server', e);
    }
  }, [servers]);

  const handleServerChange = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      const s = servers.find((srv) => srv.name === e.target.value);
      if (s) {
        setActiveServer(s);
        try {
          localStorage.setItem(`${site_name}-preferred-server`, s.name);
        } catch (err) {
          console.error('Failed to save preferred server', err);
        }
      }
    },
    [servers]
  );

  // ---------- Episodes (all episodes of the selected season) ----------
  const [episodes, setEpisodes] = useState<EpisodeInfo[]>(() =>
    mediaType === 'tv' && initialEpisodes.length > 0 ? initialEpisodes : []
  );
  const [loadingEpisodes, setLoadingEpisodes] = useState(false);
  const episodesCacheRef = useRef<Record<number, EpisodeInfo[]>>({});

  useEffect(() => {
    if (initialEpisodes.length > 0) {
      const initSeason =
        initialEpisodes[0]?.season_number || validSeasons[0]?.season_number || 1;
      episodesCacheRef.current[initSeason] = initialEpisodes;
    }
  }, [initialEpisodes, validSeasons]);

  useEffect(() => {
    if (mediaType !== 'tv' || !mediaId) return;

    const cached = episodesCacheRef.current[selectedSeason];
    if (cached && cached.length) {
      setEpisodes(cached);
      return;
    }

    let mounted = true;
    setEpisodes([]);
    setLoadingEpisodes(true);

    fetch(`/api/tv/season?id=${mediaId}&season=${selectedSeason}`)
      .then((res) => {
        if (!res.ok) throw new Error('Failed to fetch season');
        return res.json();
      })
      .then((data) => {
        if (!mounted) return;
        if (data && Array.isArray(data.episodes)) {
          episodesCacheRef.current[selectedSeason] = data.episodes;
          setEpisodes(data.episodes);
        }
      })
      .catch((err) => console.error('Failed to load season episodes:', err))
      .finally(() => {
        if (mounted) setLoadingEpisodes(false);
      });

    return () => {
      mounted = false;
    };
  }, [mediaType, mediaId, selectedSeason]);

  const displayEpisodes: EpisodeInfo[] = useMemo(() => {
    if (episodes.length > 0) return episodes;
    return Array.from(
      { length: Math.max(1, currentSeasonDetails?.episode_count || 1) },
      (_, i) => ({
        id: i + 1,
        episode_number: i + 1,
        season_number: selectedSeason,
        name: `Episode ${i + 1}`,
        overview: '',
        vote_average: 0,
        air_date: null,
        still_path: null,
        runtime: null,
      })
    );
  }, [episodes, currentSeasonDetails, selectedSeason]);

  // ---------- Scroll to player (server option + player at the top) ----------
  const scrollToPlayer = useCallback(() => {
    setTimeout(() => {
      playerContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 150);
  }, []);

  const handlePlayClick = useCallback(() => {
    if (!canPlay) return;
    setIsPlaying(true);
    scrollToPlayer();
  }, [canPlay, scrollToPlayer]);

  const handleEpisodeSelect = useCallback(
    (epNum: number) => {
      if (!canPlay) return;
      setSelectedEpisode(epNum);
      setIsPlaying(true);
      scrollToPlayer();
    },
    [canPlay, scrollToPlayer]
  );

  const handleSeasonChange = useCallback((e: React.ChangeEvent<HTMLSelectElement>) => {
    const n = Number(e.target.value);
    if (Number.isNaN(n)) return;
    setSelectedSeason(n);
    setSelectedEpisode(1);
  }, []);

  // ---------- Auto next episode ----------
  const playNextEpisode = useCallback(() => {
    if (mediaType !== 'tv') return;

    if (currentSeasonDetails && selectedEpisode < currentSeasonDetails.episode_count) {
      setSelectedEpisode(selectedEpisode + 1);
    } else {
      const idx = validSeasons.findIndex((s) => s.season_number === selectedSeason);
      if (idx !== -1 && idx < validSeasons.length - 1) {
        setSelectedSeason(validSeasons[idx + 1].season_number);
        setSelectedEpisode(1);
      }
    }
  }, [mediaType, selectedEpisode, selectedSeason, currentSeasonDetails, validSeasons]);

  // Save progress from external player messages (like vidsrc.su)
  const saveExternalProgress = useCallback(
    (progressData: any) => {
      if (!mediaId || !mediaType) return;

      const id = progressData.id ? parseInt(progressData.id) : mediaId;
      const type = progressData.type || mediaType;
      const currentTime =
        progressData.currentTime || progressData.time || progressData.seconds || 0;
      const duration =
        progressData.duration || progressData.totalTime || progressData.total_time || 0;
      const progress =
        progressData.progress ||
        (duration > 0 ? Math.round((currentTime / duration) * 100) : 0) ||
        0;

      try {
        const CONTINUE_WATCHING_KEY = `${site_name}-continuewatching`;
        const stored = localStorage.getItem(CONTINUE_WATCHING_KEY);
        let watchList: any[] = stored ? JSON.parse(stored) : [];

        const existingIndex = watchList.findIndex(
          (item) => item.id === id && item.type === type
        );

        const watchItem: any = {
          id,
          type,
          title: title || 'Unknown',
          poster: posterPath || null,
          backdrop: backdropPath || null,
          timestamp: Date.now(),
          progress,
          currentTime,
          duration,
        };
        if (mediaType === 'tv') {
          watchItem.season = selectedSeason;
          watchItem.episode = selectedEpisode;
        }

        if (existingIndex >= 0) {
          watchList[existingIndex] = { ...watchList[existingIndex], ...watchItem };
        } else {
          watchList.unshift(watchItem);
        }

        watchList = watchList.slice(0, 20);
        localStorage.setItem(CONTINUE_WATCHING_KEY, JSON.stringify(watchList));
      } catch (e) {
        console.error('Failed to save external progress:', e);
      }
    },
    [mediaId, mediaType, title, posterPath, backdropPath, selectedSeason, selectedEpisode]
  );

  // Listen for message events from iframe players (progress + ended)
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      let data: any;
      try {
        data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
      } catch {
        return; // Ignore non-JSON data
      }

      if (!data) return;

      if (data.type === 'MEDIA_DATA' && data.data) {
        saveExternalProgress(data.data);
      }

      const isEnded =
        (data.type === 'PLAYER_EVENT' && data.data?.event === 'ended') ||
        data.event === 'ended' ||
        data.type === 'ended' ||
        data.event === 'video_ended' ||
        data.event === 'complete' ||
        (data.data && data.data.event === 'ended');

      if (isEnded && autoNext) {
        playNextEpisode();
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [autoNext, playNextEpisode, saveExternalProgress]);

  // ---------- Fullscreen ----------
  useEffect(() => {
    const onChange = () => {
      setIsFullscreen(
        Boolean(document.fullscreenElement || (document as any).webkitFullscreenElement)
      );
    };
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('webkitfullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('webkitfullscreenchange', onChange);
    };
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement || (document as any).webkitFullscreenElement) {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      } else if ((document as any).webkitExitFullscreen) {
        (document as any).webkitExitFullscreen();
      }
      return;
    }
    const target: any = playerIframeRef.current || playerWrapperRef.current;
    if (!target) return;
    if (target.requestFullscreen) {
      target.requestFullscreen().catch(() => {
        (playerWrapperRef.current as any)?.requestFullscreen?.().catch(() => {});
      });
    } else if (target.webkitRequestFullscreen) {
      target.webkitRequestFullscreen();
    }
  }, []);

  // Construct play trailer URL params
  const playParams = new URLSearchParams({
    id: mediaId.toString(),
    type: mediaType,
    title: title,
    poster: posterPath || '',
    backdrop: backdropPath || '',
  });

  // Construct streaming embed URL (with autoplay)
  const getEmbedUrl = () => {
    const pattern = mediaType === 'movie' ? activeServer.moviePattern : activeServer.tvPattern;
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const logoUrl = origin ? `${origin}/logo.png` : '';
    const backUrl = origin ? `${origin}/${mediaType}/${mediaId}` : '';
    let url = pattern
      .replace('{tmdbId}', String(mediaId))
      .replace('{imdbId}', imdbId || '')
      .replace('{season}', String(selectedSeason))
      .replace('{episode}', String(selectedEpisode))
      .replace('{hex}', 'dc2626') // Red branding
      .replace('{logo}', encodeURIComponent(logoUrl))
      .replace('{backbutton}', encodeURIComponent(backUrl));

    if (url && !/autoplay=/i.test(url)) {
      url += `${url.includes('?') ? '&' : '?'}autoplay=1&autoPlay=true`;
    }
    return url;
  };

  const embedUrl = getEmbedUrl();

  return (
    <div className="space-y-6 md:space-y-8">
      {/* Score & Actions Row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
        <div className="flex items-center gap-4">
          <CircularRating rating={voteAverage} size="lg" />
          <div>
            <div className="text-xl sm:text-2xl font-bold text-white">
              {Math.round(voteAverage * 10)}%
            </div>
            <div className="text-xs sm:text-sm text-white/50">User Score</div>
          </div>
        </div>
        <div className="hidden sm:block h-10 w-px bg-white/10" />
        <div className="flex items-center gap-3 flex-wrap">
          {/* Play Button */}
          {canPlay && (
            <button
              onClick={handlePlayClick}
              className={`inline-flex items-center justify-center gap-2 px-6 py-3 bg-primary hover:bg-primary-light text-white font-semibold rounded-xl transition-all hover:scale-105 shadow-lg ${
                isPlaying ? 'ring-2 ring-primary shadow-primary/40' : 'shadow-primary/30'
              }`}
            >
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                <path d="M6.3 2.841A1.5 1.5 0 004 4.11v11.78a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
              </svg>
              <span>Play</span>
            </button>
          )}

          {/* Trailer Button */}
          <Link
            href={`/play?${playParams.toString()}`}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-primary hover:bg-primary-light text-white font-semibold rounded-xl transition-all hover:scale-105 shadow-lg shadow-primary/30"
          >
            <span>🎬</span>
            <span>Trailer</span>
          </Link>
          <MediaActions mediaType={mediaType} mediaId={mediaId} />
        </div>
      </div>

      {/* Genres */}
      <div className="flex flex-wrap gap-2">
        {genres.map((genre) => (
          <Link
            key={genre.id}
            href={`/${mediaType}/genre/${genre.id}`}
            className="px-3 sm:px-4 py-1.5 sm:py-2 bg-white/5 hover:bg-primary/20 border border-white/10 hover:border-primary/40 rounded-full text-xs sm:text-sm text-white/80 hover:text-white transition-all duration-300"
          >
            {genre.name}
          </Link>
        ))}
      </div>

      {/* Server option + Player (renders only when playing) */}
      {isPlaying && canPlay && (
        <div ref={playerContainerRef} className="space-y-4 scroll-mt-28">
          <div className="flex flex-wrap items-center justify-end gap-3">
            {/* Auto Next Episode Toggle */}
            {mediaType === 'tv' && (
              <label className="flex items-center gap-2 cursor-pointer group select-none mr-auto">
                <div className="relative">
                  <input
                    type="checkbox"
                    checked={autoNext}
                    onChange={(e) => setAutoNext(e.target.checked)}
                    className="sr-only"
                  />
                  <div
                    className={`w-10 h-6 rounded-full transition-colors duration-300 ${
                      autoNext ? 'bg-primary' : 'bg-white/10 group-hover:bg-white/20'
                    }`}
                  />
                  <div
                    className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white transition-transform duration-300 ${
                      autoNext ? 'translate-x-4' : ''
                    }`}
                  />
                </div>
                <span className="text-xs sm:text-sm font-semibold text-white/60 group-hover:text-white transition-colors">
                  Auto Next
                </span>
              </label>
            )}

            <span className="text-white/60 text-sm font-semibold">Server</span>
            <div className="relative">
              <select
                value={activeServer.name}
                onChange={handleServerChange}
                className="appearance-none bg-zinc-900/80 hover:bg-zinc-800 text-white px-3.5 py-1.5 pr-8 rounded-xl border border-white/10 hover:border-white/20 focus:border-primary/50 focus:outline-none text-sm font-semibold cursor-pointer transition-colors min-w-[150px]"
              >
                {servers.map((srv) => (
                  <option key={srv.name} value={srv.name} className="bg-zinc-900 text-white">
                    {srv.label}
                  </option>
                ))}
              </select>
              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 text-white/50">
                <svg className="fill-current h-3.5 w-3.5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">
                  <path d="M9.293 12.95l.707.707L15.657 8l-1.414-1.414L10 10.828 5.757 6.586 4.343 8z" />
                </svg>
              </div>
            </div>

            {/* Fullscreen button */}
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
              className="flex items-center justify-center p-2 rounded-xl bg-zinc-900/80 hover:bg-zinc-800 text-primary border border-white/10 hover:border-white/20 transition-all hover:scale-105 active:scale-95"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                {isFullscreen ? (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
                )}
              </svg>
            </button>
          </div>

          {/* Video Player */}
          <div
            ref={playerWrapperRef}
            className="relative w-full aspect-video rounded-2xl overflow-hidden shadow-2xl border border-white/10 bg-zinc-950"
          >
            <iframe
              ref={playerIframeRef}
              key={`player-${activeServer.name}-${selectedSeason}-${selectedEpisode}`}
              src={embedUrl}
              className="w-full h-full border-none"
              allowFullScreen
              allow="autoplay *; encrypted-media *; fullscreen *; picture-in-picture *"
            />
          </div>
        </div>
      )}

      {/* TV: all episodes of the selected season */}
      {mediaType === 'tv' && validSeasons.length > 0 && (
        <div className="space-y-4 pt-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-white/10">
            <div className="flex items-center gap-3">
              <h2 className="text-lg sm:text-xl font-semibold text-white flex items-center gap-2">
                <span className="w-1 h-4 sm:h-5 bg-primary rounded-full" />
                Episodes
              </h2>
              <span className="text-xs sm:text-sm text-white/50 font-normal">
                ({displayEpisodes.length} {displayEpisodes.length === 1 ? 'Episode' : 'Episodes'})
              </span>
            </div>

            {validSeasons.length > 1 && (
              <div className="flex items-center gap-2.5">
                <span className="text-xs sm:text-sm text-white/60 font-medium">Season</span>
                <div className="relative">
                  <select
                    value={selectedSeason}
                    onChange={handleSeasonChange}
                    className="appearance-none bg-zinc-900 hover:bg-zinc-800 text-white text-xs sm:text-sm font-semibold px-3.5 py-1.5 pr-8 rounded-xl border border-white/10 hover:border-white/20 focus:border-primary/50 focus:outline-none cursor-pointer transition-colors"
                  >
                    {validSeasons.map((s) => (
                      <option key={s.id} value={s.season_number} className="bg-zinc-900 text-white">
                        {s.name || `Season ${s.season_number}`}
                      </option>
                    ))}
                  </select>
                  <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 text-white/50">
                    <svg className="fill-current h-3.5 w-3.5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">
                      <path d="M9.293 12.95l.707.707L15.657 8l-1.414-1.414L10 10.828 5.757 6.586 4.343 8z" />
                    </svg>
                  </div>
                </div>
              </div>
            )}
          </div>

          {loadingEpisodes && episodes.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
              {Array.from({ length: Math.min(Math.max(currentSeasonDetails?.episode_count || 4, 1), 8) }).map((_, i) => (
                <div key={`skel-${i}`} className="rounded-2xl p-3 border border-white/5 bg-zinc-900/40 animate-pulse space-y-3">
                  <div className="aspect-video w-full rounded-xl bg-white/5" />
                  <div className="h-4 bg-white/10 rounded w-3/4" />
                  <div className="h-3 bg-white/5 rounded w-1/2" />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
              {displayEpisodes.map((ep) => {
                const isSelected = selectedEpisode === ep.episode_number;
                const imgPath = ep.still_path || backdropPath;
                const stillUrl = imgPath ? `https://image.tmdb.org/t/p/w500${imgPath}` : null;

                return (
                  <button
                    key={`episode-${selectedSeason}-${ep.episode_number}`}
                    type="button"
                    onClick={() => handleEpisodeSelect(ep.episode_number)}
                    className={`group relative text-left rounded-2xl p-3 border transition-all duration-300 flex flex-col ${
                      isSelected
                        ? 'bg-zinc-900/95 border-primary ring-2 ring-primary/50 shadow-[0_0_25px_rgba(220,38,38,0.25)]'
                        : 'bg-zinc-900/40 hover:bg-zinc-800/80 border-white/5 hover:border-white/20 hover:-translate-y-1'
                    }`}
                  >
                    <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-zinc-950 mb-3 ring-1 ring-white/10">
                      {stillUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={stillUrl}
                          alt={ep.name || `Episode ${ep.episode_number}`}
                          loading="lazy"
                          className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      ) : (
                        <div className="absolute inset-0 flex items-center justify-center bg-zinc-900 text-white/20">
                          <svg className="w-8 h-8" fill="currentColor" viewBox="0 0 20 20">
                            <path d="M6.3 2.841A1.5 1.5 0 004 4.11v11.78a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
                          </svg>
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent pointer-events-none" />

                      <div className="absolute top-2.5 left-2.5 z-10 pointer-events-none">
                        <span className="px-2 py-0.5 rounded-md bg-black/75 border border-white/15 text-white text-[11px] font-bold tracking-wider">
                          EP {ep.episode_number}
                        </span>
                      </div>

                      {ep.vote_average > 0 && (
                        <div className="absolute top-2 right-2 z-10 pointer-events-none">
                          <CircularRating rating={ep.vote_average} size="sm" />
                        </div>
                      )}

                      {ep.runtime && ep.runtime > 0 ? (
                        <div className="absolute bottom-2 right-2 z-10 px-1.5 py-0.5 rounded bg-black/80 border border-white/10 text-[11px] text-white/90 font-medium pointer-events-none">
                          {formatMinutes(ep.runtime)}
                        </div>
                      ) : null}

                      {canPlay && (
                        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 bg-black/40 transition-all duration-300 pointer-events-none">
                          <div className="w-11 h-11 rounded-full flex items-center justify-center bg-white/20 text-white border border-white/30">
                            <svg className="w-5 h-5 ml-0.5" fill="currentColor" viewBox="0 0 20 20">
                              <path d="M6.3 2.841A1.5 1.5 0 004 4.11v11.78a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
                            </svg>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <h3
                        className={`text-sm sm:text-base font-semibold line-clamp-1 transition-colors ${
                          isSelected ? 'text-primary' : 'text-white group-hover:text-primary'
                        }`}
                      >
                        {ep.episode_number}. {ep.name || `Episode ${ep.episode_number}`}
                      </h3>
                      <div className="flex items-center gap-2 text-xs text-white/50 font-medium">
                        {ep.air_date && <span>{formatAirDate(ep.air_date)}</span>}
                        {ep.air_date && ep.runtime && ep.runtime > 0 && (
                          <span className="w-1 h-1 rounded-full bg-white/30" />
                        )}
                        {ep.runtime && ep.runtime > 0 && <span>{formatMinutes(ep.runtime)}</span>}
                      </div>
                      {ep.overview ? (
                        <p className="text-xs text-white/50 line-clamp-2 leading-relaxed pt-0.5">
                          {ep.overview}
                        </p>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* OTT / Watch Providers */}
      <WatchProvidersSection providers={watchProviders} />

      {/* Overview */}
      <div className="space-y-2 sm:space-y-3">
        <h2 className="text-lg sm:text-xl font-semibold text-white flex items-center gap-2">
          <span className="w-1 h-4 sm:h-5 bg-primary rounded-full" />
          Overview
        </h2>
        <p className="text-sm sm:text-base lg:text-lg text-white/70 leading-relaxed">
          {overview || 'No overview available.'}
        </p>
      </div>
    </div>
  );
}

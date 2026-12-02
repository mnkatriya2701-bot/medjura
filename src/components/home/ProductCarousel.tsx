"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Shield,
  Award,
  MapPin,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize2,
  X,
  Film,
  Sparkles,
  CheckCircle2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import productsData from "@/data/products.json";
import type { Product, DivisionId } from "@/lib/types";

/** Carousel styling derived from a product's division */
const divisionSlideStyle: Record<
  DivisionId,
  { label: string; badgeClass: string; glowColor: string }
> = {
  ortho: {
    label: "Orthopedic",
    badgeClass: "bg-medjura-navy",
    glowColor: "from-medjura-teal/30",
  },
  gynec: {
    label: "Gynec",
    badgeClass: "bg-medjura-pink",
    glowColor: "from-medjura-pink/30",
  },
  physicians: {
    label: "Physicians",
    badgeClass: "bg-medjura-teal",
    glowColor: "from-medjura-teal/40",
  },
};

const slides = (productsData.products as Product[]).filter((p) => p.slide);

export function ProductCarousel() {
  const [current, setCurrent] = useState(0);
  const [animating, setAnimating] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [mediaMode, setMediaMode] = useState<"video" | "image">("video");
  const [progress, setProgress] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  const videoRefs = useRef<{ [key: string]: HTMLVideoElement | null }>({});
  const touchStartX = useRef<number | null>(null);
  const SWIPE_THRESHOLD = 50;

  const currentSlide = slides[current];
  const slideDivisions = currentSlide.divisions ?? [currentSlide.division];
  const style = divisionSlideStyle[currentSlide.division];

  // Navigate to slide
  const goTo = useCallback(
    (index: number) => {
      if (animating) return;
      setAnimating(true);
      const nextIdx = (index + slides.length) % slides.length;
      setCurrent(nextIdx);
      setProgress(0);
      setMediaMode(slides[nextIdx].video ? "video" : "image");
      setTimeout(() => setAnimating(false), 500);
    },
    [animating]
  );

  const next = useCallback(() => goTo(current + 1), [current, goTo]);
  const prev = useCallback(() => goTo(current - 1), [current, goTo]);

  // Touch controls for mobile swipe
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const deltaX = e.changedTouches[0].clientX - touchStartX.current;
    if (deltaX > SWIPE_THRESHOLD) prev();
    else if (deltaX < -SWIPE_THRESHOLD) next();
    touchStartX.current = null;
  };

  // Synchronize active video playback when slide or mediaMode changes
  useEffect(() => {
    slides.forEach((s, idx) => {
      const v = videoRefs.current[s.id];
      if (!v) return;
      if (idx === current && mediaMode === "video") {
        v.muted = isMuted;
        v.play()
          .then(() => setIsPlaying(true))
          .catch(() => {
            // Autoplay with audio was blocked or interrupted
          });
      } else {
        v.pause();
        v.currentTime = 0;
      }
    });
  }, [current, mediaMode, isMuted]);

  // Auto-advance timer (pauses when user unmuted to listen, when hovering, or modal is open)
  useEffect(() => {
    if (isModalOpen || isHovered || !isMuted) return;

    const t = setInterval(next, 6000);
    return () => clearInterval(t);
  }, [next, isModalOpen, isHovered, isMuted]);

  // Handle Play/Pause toggle
  const togglePlay = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    const v = videoRefs.current[currentSlide.id];
    if (!v) return;
    if (v.paused) {
      v.play()
        .then(() => setIsPlaying(true))
        .catch(() => {});
    } else {
      v.pause();
      setIsPlaying(false);
    }
  };

  // Handle Mute/Unmute toggle
  const toggleMute = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    const newMuted = !isMuted;
    setIsMuted(newMuted);
    const v = videoRefs.current[currentSlide.id];
    if (v) {
      v.muted = newMuted;
      if (v.paused) {
        v.play()
          .then(() => setIsPlaying(true))
          .catch(() => {});
      }
    }
  };

  // Close modal on Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsModalOpen(false);
    };
    if (isModalOpen) {
      window.addEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "hidden";
    }
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "auto";
    };
  }, [isModalOpen]);

  return (
    <section className="relative min-h-[92vh] bg-gradient-to-r from-blue-950 via-indigo-950 to-pink-950 overflow-hidden flex items-center">
      {/* ── Ambient glow & decorative background shapes ─────────────── */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-[-80px] right-[-60px] w-[500px] h-[500px] rounded-full bg-pink-700/20 blur-3xl animate-pulse" />
        <div className="absolute bottom-[-60px] left-[-60px] w-[420px] h-[420px] rounded-full bg-blue-800/25 blur-3xl" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[700px] rounded-full bg-indigo-900/25 blur-3xl" />

        {/* Subtle grid dots */}
        <svg
          className="absolute inset-0 w-full h-full opacity-[0.04]"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <pattern
              id="dots"
              x="0"
              y="0"
              width="24"
              height="24"
              patternUnits="userSpaceOnUse"
            >
              <circle cx="2" cy="2" r="1.5" fill="white" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#dots)" />
        </svg>
      </div>

      <div className="container-site relative z-10 w-full py-14 lg:py-20">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* ── LEFT: Brand text ──────────────────────── */}
          <div className="text-white order-2 lg:order-1 lg:col-span-7">
            {/* Division & Feature Badges */}
            <div className="flex flex-wrap items-center gap-2.5 mb-6 justify-center lg:justify-start">
              <span className="badge-ortho">Orthopedic Division</span>
              <span className="badge-gynec">Gynec Division</span>
              <span className="badge-physicians">Physicians Division</span>
              {currentSlide.video && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-medjura-green/20 border border-medjura-green/40 text-medjura-leaf animate-pulse">
                  <Film className="w-3.5 h-3.5" />
                  Video Available
                </span>
              )}
            </div>

            <h1 className="heading-display text-4xl sm:text-5xl md:text-6xl leading-[1.1] mb-5 text-center lg:text-left">
              Where Medicine
              <span className="block text-medjura-green mt-1">
                Meets Justice
              </span>
            </h1>

            <p className="text-white/75 text-base md:text-lg leading-relaxed mb-8 max-w-xl mx-auto lg:mx-0 text-center lg:text-left">
              Medjura Lifecare Pvt. Ltd. — trusted pharma company across India.
              Science-backed Orthopedic, Gynec, and Physicians formulations,
              delivered with clinical integrity and certified excellence.
            </p>

            {/* CTAs */}
            <div className="flex flex-wrap items-center gap-3.5 mb-10 justify-center lg:justify-start">
              <Link href="/products" className="btn-primary px-7 py-3 text-sm">
                Explore Products <ArrowRight className="w-4 h-4" />
              </Link>

              {currentSlide.video ? (
                <button
                  type="button"
                  onClick={() => setIsModalOpen(true)}
                  className="inline-flex items-center gap-2.5 px-6 py-3 rounded-lg bg-medjura-green text-white text-sm font-semibold hover:bg-medjura-leaf transition-all shadow-lg shadow-medjura-green/25 hover:shadow-medjura-green/40 group"
                >
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-white"></span>
                  </span>
                  <Play className="w-4 h-4 fill-white group-hover:scale-110 transition-transform" />
                  Watch {currentSlide.name} Video
                </button>
              ) : null}

              <Link
                href="/contact"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-white/25 text-white text-sm font-semibold hover:bg-white/10 hover:border-white/50 transition-all"
              >
                Contact Us
              </Link>
            </div>

            {/* Trust row */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-4 text-sm text-white/60">
              <span className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-medjura-teal shrink-0" />
                Quality Assured
              </span>
              <span className="flex items-center gap-2">
                <Award className="w-4 h-4 text-medjura-green shrink-0" />
                Science-Backed
              </span>
              {/* Location — premium pill */}
              <span className="inline-flex items-center gap-2 bg-white/10 border border-white/20 px-4 py-1.5 rounded-full text-white font-medium text-sm">
                <MapPin className="w-4 h-4 text-pink-300 shrink-0" />
                Ahmedabad, Gujarat
              </span>
            </div>
          </div>

          {/* ── RIGHT: Product Video / Visual Showcase ───────────────── */}
          <div
            className="order-1 lg:order-2 lg:col-span-5 flex flex-col items-center gap-4"
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
          >
            {/* Interactive Media Showcase Card */}
            <div className="relative w-full max-w-[390px] sm:max-w-[420px]">
              {/* Dynamic colorful brand glow */}
              <div
                className={cn(
                  "absolute inset-4 rounded-3xl bg-gradient-to-br blur-3xl transition-all duration-700 opacity-60",
                  style.glowColor,
                  "to-transparent"
                )}
              />

              {/* Showcase Frame with glass styling */}
              <div
                className="relative aspect-[4/5] w-full rounded-3xl overflow-hidden shadow-2xl border border-white/20 bg-slate-950/85 backdrop-blur-xl touch-pan-y group select-none"
                onTouchStart={handleTouchStart}
                onTouchEnd={handleTouchEnd}
              >
                {/* Slides Layer */}
                {slides.map((s, i) => {
                  const isActive = i === current;
                  const isCurrentVideo = s.video && mediaMode === "video";

                  return (
                    <div
                      key={s.id}
                      className={cn(
                        "absolute inset-0 transition-all duration-500 flex items-center justify-center",
                        isActive
                          ? "opacity-100 scale-100 z-10"
                          : "opacity-0 scale-95 pointer-events-none z-0"
                      )}
                    >
                      {s.video && mediaMode === "video" ? (
                        <div className="relative w-full h-full flex items-center justify-center overflow-hidden bg-black/80">
                          {/* Ambient blurred backdrop video for cinematic edge-to-edge richness */}
                          <video
                            src={s.video}
                            muted
                            playsInline
                            loop
                            aria-hidden="true"
                            className="absolute inset-0 w-full h-full object-cover blur-2xl opacity-40 scale-125 pointer-events-none"
                          />

                          {/* Crisp foreground video (100% visible, no clinical details cropped) */}
                          <video
                            ref={(el) => {
                              videoRefs.current[s.id] = el;
                            }}
                            src={s.video}
                            muted={isMuted}
                            playsInline
                            loop
                            preload="metadata"
                            onTimeUpdate={(e) => {
                              if (isActive) {
                                const v = e.currentTarget;
                                setProgress(
                                  v.duration
                                    ? (v.currentTime / v.duration) * 100
                                    : 0
                                );
                              }
                            }}
                            onClick={togglePlay}
                            className="relative z-10 w-full h-full object-contain cursor-pointer"
                          />
                        </div>
                      ) : (
                        <div className="relative w-full h-full p-6 flex items-center justify-center bg-gradient-to-b from-white/10 to-black/40">
                          <Image
                            src={s.image}
                            alt={s.name}
                            fill
                            className="object-contain p-4 transition-transform duration-500 group-hover:scale-105"
                            sizes="(max-width: 768px) 90vw, 42vw"
                            priority={i === 0}
                          />

                          {/* Overlay CTA to switch to video if available */}
                          {s.video && (
                            <button
                              type="button"
                              onClick={() => setMediaMode("video")}
                              className="absolute bottom-6 z-20 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-medjura-green text-white text-xs font-semibold shadow-lg hover:bg-medjura-leaf transition-all"
                            >
                              <Play className="w-3.5 h-3.5 fill-current" />
                              Watch Video Presentation
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* ── Top Bar Overlay Controls ────────────────────────── */}
                <div className="absolute top-3.5 inset-x-3.5 z-30 flex items-center justify-between pointer-events-auto">
                  {/* Media Switcher (Video vs Photo) */}
                  {currentSlide.video ? (
                    <div className="flex items-center gap-1 bg-black/60 backdrop-blur-md border border-white/20 rounded-full p-1 text-xs">
                      <button
                        type="button"
                        onClick={() => setMediaMode("video")}
                        className={cn(
                          "flex items-center gap-1 px-3 py-1 rounded-full font-semibold transition-all",
                          mediaMode === "video"
                            ? "bg-medjura-green text-white shadow-sm"
                            : "text-white/70 hover:text-white"
                        )}
                      >
                        <Film className="w-3 h-3" /> Video
                      </button>
                      <button
                        type="button"
                        onClick={() => setMediaMode("image")}
                        className={cn(
                          "flex items-center gap-1 px-3 py-1 rounded-full font-semibold transition-all",
                          mediaMode === "image"
                            ? "bg-white/25 text-white shadow-sm"
                            : "text-white/70 hover:text-white"
                        )}
                      >
                        Pack Shot
                      </button>
                    </div>
                  ) : (
                    <div />
                  )}

                  {/* Actions: Sound toggle & Fullscreen Modal */}
                  <div className="flex items-center gap-1.5 ml-auto">
                    {currentSlide.video && mediaMode === "video" && (
                      <button
                        type="button"
                        onClick={toggleMute}
                        aria-label={isMuted ? "Unmute video" : "Mute video"}
                        title={isMuted ? "Turn sound ON" : "Turn sound OFF"}
                        className="w-8 h-8 rounded-full bg-black/60 backdrop-blur-md border border-white/20 text-white/90 hover:text-white hover:bg-black/85 flex items-center justify-center transition-all shadow-md"
                      >
                        {isMuted ? (
                          <VolumeX className="w-4 h-4 text-white/70" />
                        ) : (
                          <Volume2 className="w-4 h-4 text-medjura-green animate-pulse" />
                        )}
                      </button>
                    )}

                    {currentSlide.video && (
                      <button
                        type="button"
                        onClick={() => setIsModalOpen(true)}
                        aria-label="Expand video fullscreen"
                        title="Watch in High Definition"
                        className="w-8 h-8 rounded-full bg-black/60 backdrop-blur-md border border-white/20 text-white/90 hover:text-white hover:bg-black/85 flex items-center justify-center transition-all shadow-md"
                      >
                        <Maximize2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* ── Bottom Overlay: Progress Bar & Play/Pause ───────── */}
                {currentSlide.video && mediaMode === "video" && (
                  <div className="absolute bottom-0 inset-x-0 z-30 p-3 bg-gradient-to-t from-black/85 via-black/40 to-transparent flex flex-col gap-2">
                    {/* Glowing progress line */}
                    <div className="w-full bg-white/20 h-1 rounded-full overflow-hidden">
                      <div
                        className="bg-medjura-green h-full rounded-full transition-all duration-150"
                        style={{ width: `${progress}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs text-white/80">
                      <button
                        type="button"
                        onClick={togglePlay}
                        className="inline-flex items-center gap-1.5 hover:text-white font-medium transition-colors"
                      >
                        {isPlaying ? (
                          <>
                            <Pause className="w-3.5 h-3.5 fill-current" /> Pause
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5 fill-current" /> Play
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={toggleMute}
                        className="inline-flex items-center gap-1 hover:text-white text-[11px] font-medium transition-colors"
                      >
                        {isMuted ? "Tap for sound 🔈" : "Audio Playing 🔊"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Glassmorphism Product Info Card */}
            <div className="w-full max-w-[390px] sm:max-w-[420px] bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl px-6 py-3.5 text-center shadow-xl">
              <div className="flex items-center justify-center gap-1.5 mb-1.5 flex-wrap">
                {slideDivisions.map((divId) => (
                  <span
                    key={divId}
                    className={cn(
                      "inline-block text-[10px] font-bold uppercase tracking-[0.15em] px-3 py-0.5 rounded-full text-white",
                      divisionSlideStyle[divId].badgeClass
                    )}
                  >
                    {divisionSlideStyle[divId].label}
                  </span>
                ))}
                {currentSlide.video && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.1em] px-2.5 py-0.5 rounded-full bg-medjura-green text-white shadow-sm">
                    <Film className="w-3 h-3" /> Video
                  </span>
                )}
              </div>
              <h3
                className="text-white text-xl font-extrabold"
                style={{ fontFamily: "var(--font-plus-jakarta)" }}
              >
                {currentSlide.name}
              </h3>
              <p className="text-white/70 text-xs mt-1 leading-snug">
                {currentSlide.tagline}
              </p>
            </div>

            {/* Navigation controls */}
            <div className="flex items-center gap-4 mt-1">
              <button
                onClick={prev}
                aria-label="Previous product"
                className="w-9 h-9 rounded-full border border-white/20 text-white/70 hover:bg-white/15 hover:text-white flex items-center justify-center transition-all"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              {/* Slide indicators with Video indicator dots */}
              <div className="flex items-center gap-2">
                {slides.map((s, i) => (
                  <button
                    key={s.id}
                    onClick={() => goTo(i)}
                    aria-label={`Slide ${i + 1}: ${s.name}`}
                    title={`${s.name}${s.video ? " (Video available)" : ""}`}
                    className={cn(
                      "h-2 rounded-full transition-all duration-300 relative",
                      i === current
                        ? "w-8 bg-medjura-green shadow-sm shadow-medjura-green/50"
                        : "w-2 bg-white/30 hover:bg-white/60",
                      s.video && i !== current && "ring-1 ring-medjura-green/70"
                    )}
                  />
                ))}
              </div>

              <button
                onClick={next}
                aria-label="Next product"
                className="w-9 h-9 rounded-full border border-white/20 text-white/70 hover:bg-white/15 hover:text-white flex items-center justify-center transition-all"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Cinematic Fullscreen Video Modal ───────────────────────── */}
      {isModalOpen && currentSlide.video && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 md:p-8 bg-black/90 backdrop-blur-xl animate-in fade-in duration-200"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="relative w-full max-w-4xl bg-slate-900 border border-white/20 rounded-3xl overflow-hidden shadow-2xl flex flex-col md:flex-row max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Close button */}
            <button
              onClick={() => setIsModalOpen(false)}
              aria-label="Close modal"
              className="absolute top-4 right-4 z-40 w-9 h-9 rounded-full bg-black/60 border border-white/20 text-white/80 hover:text-white hover:bg-black/90 flex items-center justify-center transition-all"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Video Player Column */}
            <div className="relative md:w-3/5 bg-black flex items-center justify-center aspect-[9/14] md:aspect-auto min-h-[320px] md:min-h-[500px]">
              <video
                src={currentSlide.video}
                controls
                autoPlay
                playsInline
                className="w-full h-full object-contain max-h-[75vh]"
              />
            </div>

            {/* Product Details Column */}
            <div className="p-6 md:p-8 md:w-2/5 flex flex-col justify-between overflow-y-auto text-white">
              <div>
                <div className="flex items-center gap-2 mb-3">
                  {slideDivisions.map((divId) => (
                    <span
                      key={divId}
                      className={cn(
                        "text-[10px] font-bold uppercase tracking-[0.15em] px-3 py-0.5 rounded-full text-white",
                        divisionSlideStyle[divId].badgeClass
                      )}
                    >
                      {divisionSlideStyle[divId].label}
                    </span>
                  ))}
                  <span className="text-[10px] font-bold uppercase tracking-[0.1em] px-2.5 py-0.5 rounded-full bg-medjura-green text-white">
                    HD Video
                  </span>
                </div>

                <h3
                  className="text-2xl md:text-3xl font-extrabold mb-2"
                  style={{ fontFamily: "var(--font-plus-jakarta)" }}
                >
                  {currentSlide.name}
                </h3>

                <p className="text-medjura-teal text-sm font-semibold mb-3">
                  {currentSlide.headline ?? currentSlide.tagline}
                </p>

                <p className="text-white/75 text-xs md:text-sm leading-relaxed mb-4">
                  {currentSlide.description}
                </p>

                {/* Composition */}
                <div className="bg-white/5 border border-white/10 rounded-xl p-3 mb-4">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-medjura-leaf block mb-1">
                    Composition
                  </span>
                  <p className="text-white/80 text-xs leading-relaxed">
                    {currentSlide.composition}
                  </p>
                </div>

                {/* Key Indications */}
                {currentSlide.indications && currentSlide.indications.length > 0 && (
                  <div className="mb-6">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-white/60 block mb-2">
                      Key Indications
                    </span>
                    <ul className="space-y-1.5">
                      {currentSlide.indications.slice(0, 3).map((ind, idx) => (
                        <li
                          key={idx}
                          className="flex items-center gap-2 text-xs text-white/80"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-medjura-green shrink-0" />
                          <span>{ind}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* View Full Product Button */}
              <div className="pt-4 border-t border-white/10">
                <Link
                  href={`/products/${currentSlide.division}#${currentSlide.id}`}
                  onClick={() => setIsModalOpen(false)}
                  className="btn-primary w-full py-3 text-sm flex items-center justify-center gap-2"
                >
                  View Complete Product Page
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";

const WALKTHROUGH_SRC = "/videos/intellescope-walkthrough-intro-voiceover.mp4";

/**
 * Featured landing walkthrough — muted autoplay loop until the visitor clicks
 * for sound. Video keeps the large frame; product copy sits in a side card.
 */
export function WalkthroughVideoCard() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [soundOn, setSoundOn] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = true;
    void video.play().catch(() => {
      // Autoplay can still fail in strict environments.
    });
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !soundOn;
    if (soundOn) {
      void video.play().catch(() => {
        video.muted = true;
        setSoundOn(false);
      });
    }
  }, [soundOn]);

  function toggleSound() {
    setSoundOn((prev) => !prev);
  }

  return (
    <div
      id="threat-intel-walkthrough"
      className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-[minmax(0,1fr)_340px]"
    >
      <article className="overflow-hidden rounded-xl border border-foreground/10 bg-black">
        <div className="relative aspect-[4/3] w-full bg-black sm:aspect-[3/2] md:min-h-[520px]">
          <video
            ref={videoRef}
            className="absolute inset-0 h-full w-full object-cover"
            src={WALKTHROUGH_SRC}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            aria-label="Intellescope walkthrough introduction"
          />

          <button
            type="button"
            onClick={toggleSound}
            className="absolute bottom-4 right-4 z-10 inline-flex items-center gap-2 rounded-full border border-foreground/20 bg-black/55 px-3 py-1.5 text-[13px] font-medium text-foreground backdrop-blur-sm transition-colors hover:border-foreground/40 hover:bg-black/70"
            aria-pressed={soundOn}
            aria-label={soundOn ? "Mute walkthrough video" : "Unmute walkthrough video"}
          >
            {soundOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            {soundOn ? "Sound on" : "Sound off · click for audio"}
          </button>
        </div>
      </article>

      <aside className="flex flex-col justify-center gap-4 rounded-xl border border-foreground/10 bg-foreground/[0.02] p-6 md:p-8">
        <div className="text-[13px] uppercase tracking-[0.18em] text-foreground/70">
          Product walkthrough
        </div>
        <h2 className="text-2xl font-medium tracking-tight text-foreground md:text-3xl">
          Threat intelligence, for everyone.
        </h2>
        <p className="text-[14px] leading-relaxed text-foreground/70 md:text-[15px]">
          Paste any IP, domain, URL, or hash — get a clear verdict in seconds, with confidence,
          uncertainty, and source agreement. Your AI analyst researches actors and CVEs, uses
          connectors instantly, and exports a shareable report.
        </p>
      </aside>
    </div>
  );
}

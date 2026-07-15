/** Fixed site-wide canvas atmosphere — gradients + grain under all app chrome. */

export function SiteAtmosphere() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <div className="absolute inset-0 bg-background" />
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(ellipse 80% 50% at 50% -10%, rgba(var(--atmosphere-cyan), var(--atmosphere-cyan-alpha)), transparent 55%), radial-gradient(ellipse 60% 40% at 80% 100%, rgba(var(--atmosphere-wash), var(--atmosphere-wash-alpha)), transparent 50%)",
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          opacity: "var(--atmosphere-grain)",
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
        }}
      />
    </div>
  );
}

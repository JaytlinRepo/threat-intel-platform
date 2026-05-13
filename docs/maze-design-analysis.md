# Design analysis — mazehq.com

A teardown of the visual language and motion design used on Maze's marketing site. Captured for reference when building hero / brand surfaces on the threat-intel platform. This is style + motion only — product copy and tab names are intentionally ignored.

---

## 1 · Palette

Everything sits inside a tightly constrained dark palette. No gradients on chrome, no decorative shadows, no pastels.

| Token | Value | Where it appears |
|---|---|---|
| Surface (base) | `#0F1523` (rgb 15, 21, 35) | `body` background. Dark navy with a hint of warmth. |
| Surface (raised) | ≈`#161B2A` | Card backgrounds, inset panels — barely lighter than base. |
| Text (primary) | `#D6D8D8` (rgb 214, 216, 216) | All headings and body text. Notably *not* pure white — a warm off-white that softens the dark base. |
| Text (muted) | ≈`rgba(214,216,216, 0.55)` | Subheads, metadata, captions. |
| Hairline | `#D6D8D8` at low opacity | All borders, including the CTA pill outline. There is no separate border color — it's the text color at low alpha. |
| Accent (cyan) | ≈`#7DD3E0` (the cooler particle hue) | Particle system only. Never used on chrome. |
| Accent (magenta) | ≈`#C66EE0` (the warmer particle hue) | Particle system only. Plus the small "Book Demo" indicator dot. |

The big move: **the accent colors live exclusively inside the particle system and a single 4px CTA indicator dot.** They never appear on buttons, nav, type, or borders. This is what makes the page feel disciplined despite being colorful at the centerpiece.

---

## 2 · Typography

| Use | Family | Size | Weight | Tracking | Leading |
|---|---|---|---|---|---|
| Hero H1 | Roobert | ~54px (3.4rem) | 500 | -0.02em | 0.9 (very tight) |
| Section H2 | Roobert | ~47px | 500 | -0.02em | ~1.02 |
| Stat numerals | Roobert | ~36px | 500 | -0.03em | 1.0 |
| Body | Roobert | 16px | 400 | normal | 1.5 |
| Eyebrow / labels | Roobert | 11–12px | 500 | +0.18em uppercase | 1.0 |
| Mono / progress markers (`01 02 03`) | mono | 11–12px | 400 | wide tracking | — |

**Roobert is a paid commercial typeface.** Reasonable open substitutes that hit the same character: **Inter** (weight 500, letter-spacing -0.02em), **Söhne** if licensed, **GT Walsheim** if licensed. The platform already loads Inter via `next/font/google`, so Inter at weight 500 with tight tracking is the right substitute.

The whole site uses **medium weight** (500) for display type. Not bold. The slightly thinner stroke is what gives the page its calm-density feeling. Bold weight would dominate the particle field; 500 lets the type recede slightly so the centerpiece reads first.

---

## 3 · The centerpiece — the spinning particle sphere

This is the entire visual identity. Everything else is restraint to let it breathe.

### What it is

- A single `<canvas>` element, rendered at 2x DPR (2400×1456 internal for 1200×728 display).
- Container class: `s-gfx js-gfx` ("graphics" prefix). No three.js script tag. No external WebGL library detected on the page.
- **It is a 2D canvas particle system** with a custom JavaScript renderer doing the 3D math. Rotation happens by recomputing particle positions each frame, not via CSS transform.
- Several thousand particles distributed on (or near) the surface of a sphere. Each particle is one of two colors — a cool cyan or a warm magenta — assigned at initialization.
- The sphere rotates slowly around the Y-axis. Continuous, no easing — constant angular velocity.
- Particles farther from the camera (negative z after rotation) draw smaller, dimmer, and *behind* the closer particles. No occlusion-culling — back-facing particles still draw, just at low alpha. This is what gives the sphere its volumetric, "constellation" feel rather than reading as a flat ring of dots.
- Slight per-particle jitter: each frame, particles wobble a tiny amount perpendicular to the sphere surface. Subtle — you only notice if you watch one particle, but it's what makes the whole field feel alive instead of mechanical.

### How it integrates with scroll

The particles **don't just rotate** — they also **disperse and re-form** as you scroll. Three roughly-distinguishable states observed:

1. **Hero (scroll = 0)** — tight sphere, well-defined surface.
2. **Section 02 (mid-scroll)** — sphere stays mostly tight but the front of it parts so a "card" can sit on top with the sphere visible behind it.
3. **Section 03 (further scroll)** — sphere disperses substantially. Particles spread vertically across the viewport, forming a wider, cloudier distribution. By this point individual particles read more clearly than the sphere shape.

The transition is driven by scroll position, not by section index — particles flow smoothly between states as you scroll. Each particle has a "target position" that's interpolated based on scroll progress.

A scroll progress indicator at the top of the viewport (`01 ......... 02 ......... 03`) animates a glowing dot between markers as you scroll, in sync with the particle field's state transition. This is the only piece of explicit "you are here" UI; everything else relies on the particle behavior to communicate progress.

### Color logic per particle

Two source colors, each particle gets one at init. The distribution is roughly:
- ~50% cyan
- ~50% magenta
- A small fraction (5–10%) seems slightly brighter / hotter — these are the highlight particles that pop visually.

Alpha is driven by depth: closer particles draw at ~0.85 alpha, farther at ~0.25.

---

## 4 · Chrome — nav, CTA, announcement

Everything else is intentionally quiet so the sphere reads as the focal point.

### Top nav

- 72px tall, transparent background (`rgba(0,0,0,0)`), no backdrop-filter blur.
- Logo wordmark left, 5 nav items center-ish, "Book Demo" pill right.
- The visible "horizontal line under the nav" is **not** a border on the header. It's a separate `<div>` with dotted ticks (`01 ... 02 ... 03` on inner pages) or a thin dotted rule on the home page — same component as the progress indicator, just sitting at the top of the section.

### "Book Demo" CTA pill

- Transparent background. Border = text-color (`#D6D8D8`) at low alpha. No fill.
- Small purple-magenta indicator dot (~6px) on the left side of the text — looks like an SVG with a radial gradient.
- Border-radius: pill (full).
- Hover: presumably the border brightens; couldn't verify without hovering.
- Padding: small, ~10px horizontal, button height ~36–40px.

### Announcement chip

- Small pill at the top of the hero ("Maze Launches AI Agents for Remediation - Read More").
- Same hairline-on-transparent pattern as the CTA, with a tiny circular icon glyph on the left.
- Sits above the hero headline, centered.
- This is the single piece of "marketing news" on the page — everything else is product framing.

### Customer logo row

- Bottom of the hero. Customer wordmarks in `#D6D8D8` at ~50% opacity, laid out evenly with dotted rule separators between them.
- No background card. No "trusted by" header. Just the logos floating on the dark base.

---

## 5 · Layout patterns

| Pattern | How it appears |
|---|---|
| **Centered focal column** | The hero headline is centered. Subhead centered below. CTA centered below that. Compliance/customer row spans wider but is still balanced around the center axis. |
| **Anchored corner labels** | On scroll-revealed sections, small labels (`01`, `02`, `AI Vulnerability Analyst`, percentages like `93%`) anchor in the corners of the sphere's bounding box. They feel placed in 3D space relative to the sphere, not in document flow. |
| **Inset "diagnostic" cards** | When the sphere disperses, faint translucent rectangles appear over the particle field with single-line labels ("Rule-based logic and scoring criteria can't accurately identify false-positives", etc.). These cards have very low contrast — they read more as overlays on the particle field than as standalone components. |
| **Section progress dots** | `01 ........ 02 ........ 03` runs across the viewport with a glowing animated dot at the current scroll position. |
| **Marquee logo row** | Customer logos at the bottom of the hero with dotted separators. No background. |

The grid feels closer to "anchored callouts on a 3D scene" than "rows in a document." The sphere is the page; everything else attaches to it.

---

## 6 · Motion design — full timing inventory

| Element | Motion |
|---|---|
| **Particle sphere rotation** | Constant angular velocity around Y-axis. No easing. ~0.002–0.005 radians/frame at 60fps = one rotation every ~30–60 seconds. Slow. Almost imperceptible if you're not looking for it. |
| **Particle jitter** | Per-frame perlin-ish wobble, very small amplitude. Adds organic feel. |
| **Sphere dispersion on scroll** | Particles interpolate from "tight sphere" toward "wide dispersed cloud" as scroll progress grows. Likely linear interpolation between two precomputed target distributions per scroll-controlled value. |
| **Scroll progress dot** | Smooth slide between section markers; subtle glow. |
| **Section text entrance** | Each section's headline fades in + slides up ~12–16px when entering the viewport. Standard intersection-observer + transition. Duration ~600ms, eased. |
| **Hover states on nav** | Subtle color shift (full white → muted white). 150–200ms. |
| **CTA pill** | Border brightens on hover; ~150ms. |
| **Cookie banner / modals** | Appear with a slide-up + fade. Standard. |

The motion philosophy: **one slow continuous animation (the sphere), and short crisp transitions for everything else.** No bouncy springs, no parallax distortion, no scroll-jacked sequences (the page scrolls normally — the sphere just *responds* to scroll position, it doesn't take over the scroll).

---

## 7 · What translates directly to the threat-intel platform

The mazehq.com aesthetic and our `docs/ui-vocabulary.md` are tonally aligned: dark, restrained, no gradients on chrome, severity color used only where meaningful, all type weight 500, motion confined to one continuous element + crisp transitions. The directly applicable patterns:

1. **The particle sphere as a hero centerpiece.** Builds in this PR as `components/design-system/particle-globe.tsx`.
2. **Text-color-at-low-alpha as the universal border treatment.** Replaces the current neutral-200 / neutral-300 borders on dark surfaces.
3. **Medium weight (500) for display type with tight tracking (-0.02em).** Already mostly matches what we have on the platform.
4. **Single-element motion identity.** The whole platform shouldn't be animated; one continuous element on each marketing/hero surface, everything else still.
5. **Eyebrow + headline + subhead column-centered hero layout.** With the globe behind, this is the template for the platform's marketing landing.
6. **Color confined to a single "spectacle" element + a single 4px indicator dot.** Severity tokens stay confined to score chips and verdict bars; the brand cyan/magenta lives in the globe and an optional indicator on the CTA.

## 8 · What doesn't translate

- **Scroll-driven sphere dispersion** is over-engineered for an enterprise security buyer's first-visit. We'll do **rotation only** — no dispersion states. The buyer doesn't need the showmanship; they need to trust that the platform is built.
- **The translucent diagnostic cards over the particle field** are pretty but reduce legibility. We won't reproduce this — the doc explicitly prefers high-contrast, defensible display.
- **The marquee customer-logo row** is a marketing trope. Keep the compliance badges (SOC 2 / ISO / GDPR) but not the customer logos until we have real ones.

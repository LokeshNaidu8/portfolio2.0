# Portfolio — Next.js · GSAP · HeroUI

A minimal, pastel-only developer portfolio with a Barba-style page curtain, GSAP
scroll choreography, and a theme engine that does light/dark, six presets, and a
drag-to-pick custom accent.

## Run it

```bash
npm install
npm run dev     # http://localhost:3000
```

Node 18.18+ required (Next 15). The build fetches Bricolage Grotesque, Manrope
and JetBrains Mono from Google Fonts, so the build machine needs network access
to `fonts.googleapis.com` — or swap `next/font/google` for `next/font/local`.

## Where to edit

| What | File |
| --- | --- |
| Your name, bio, projects, links | `lib/site.ts` |
| Palette maths, presets, pastel clamp | `lib/palette.ts` |
| Page transition timings | `components/transition/transition-provider.tsx` |
| Theme picker UI | `components/theme/theme-studio.tsx` |
| Fonts | `app/layout.tsx` |
| Colour tokens, type scale, utilities | `app/globals.css` |

Search for `TODO` in `lib/site.ts` — that's every placeholder.

## About Barba.js

Barba is not installed, and it can't be. Barba works by intercepting anchor
clicks, fetching the next page's **HTML document** over AJAX, and swapping a
container element. Next.js already owns routing, hydration and prefetching, so
Barba either fights the App Router or breaks hydration outright.

`components/transition/transition-provider.tsx` implements Barba's actual model
on top of the App Router:

```
click → cover() → router.push() → pathname commits → reveal()
```

- `TransitionLink` intercepts the click (keeping a real `href`, so
  middle-click, cmd-click and crawlers still work) and calls `navigate()`.
- `cover()` runs the leave timeline — six panels wipe up with a stagger, and the
  destination route name rises into the curtain.
- `router.push()` performs the swap Barba would have done itself.
- A `useEffect` on `usePathname` runs `reveal()` once the new route commits.

Same feel as Barba, one fewer library, and no fight with the router.

The curtain doubles as the page-load intro: panels ship covered from the server
(`.curtain-panel` in `globals.css`) and the first `reveal()` lifts them.

## Theme engine

`buildVars()` in `lib/palette.ts` generates every colour on the page from two
numbers — hue and softness — and writes them to `<html>` as HSL channel
variables. Tailwind reads those variables (`hsl(var(--accent))`), so one
`style.setProperty` re-skins the entire site with no re-render.

Softness is clamped to **45% saturation max**, which is why no palette, preset or
custom, can go vibrant. Raise `SOFTNESS_MAX` if you ever want that.

Four tokens do all the work:

- `--ink` / `--muted` — text
- `--bg` / `--surface` / `--line` — structure
- `--accent` — fills; `--accent-ink` is the only colour that goes *on* a fill
- `--accent-text` — accent used as text on the page background (separate
  lightness so it stays readable in both light and dark)

Selection persists to `localStorage`, and the inline script in `app/layout.tsx`
re-applies it before first paint so there's no flash of the default theme. That
script duplicates the maths in `lib/palette.ts` on purpose — an import would run
after hydration. **If you change `buildVars`, change the script too.**

## GSAP

- `PageShell` — staggers anything marked `data-enter` on route entry
- `Reveal` — ScrollTrigger reveal, optionally staggering its own children
- `Magnetic` — cursor-follow, used on two CTAs only
- `SmoothScroll` — Lenis wired into GSAP's ticker so ScrollTrigger stays in sync

ScrollTrigger is free under GSAP's standard no-charge licence. Every timeline
checks `prefers-reduced-motion` and collapses to near-zero duration.

## HeroUI

Used deliberately narrowly: `Modal`, `Slider`, `Tooltip` and `Button` inside the
theme studio, restyled via `classNames` to consume the CSS variables above. The
rest of the site is plain Tailwind — HeroUI's own theme layer would fight the
palette engine for control of the same tokens.

Set up for **Tailwind 4** the way HeroUI 2.8+ expects it: no
`tailwind.config.ts`, the plugin exported from `hero.ts`, and `@plugin` /
`@source` / `@custom-variant` / `@theme inline` declared at the top of
`app/globals.css`. (HeroUI 2.8 bundles Tailwind 4 types, so a v3 config will not
typecheck against it.)

## Deploy

Push to GitHub, import on Vercel, no env vars needed. The contact form composes
a `mailto:` link — swap `handleSubmit` in `components/sections/contact-form.tsx`
for a POST to `/api/contact` when you want real submissions.

## Verified

`npm run build` passes clean: 5 static routes, ~150 kB first load JS on the
heaviest page, no type errors.

## Known trade-offs

- The no-flash script in `app/layout.tsx` sits at the end of `<body>` so it runs
  after next-themes has set the `dark` class. Browsers can theoretically paint
  before it executes; in practice it lands within the same frame.
- `Marquee` duplicates its word list four times to loop seamlessly at
  `xPercent: -50`. If you change the number of copies, keep it even.
- Six curtain panels is the sweet spot on desktop. On very narrow screens the
  stagger reads as one sheet, which is fine — adjust `PANEL_COUNT` if you want
  the columns to be legible on mobile too.

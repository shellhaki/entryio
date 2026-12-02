# Design system
Written from guides/design-principles/SKILL.md on 2026-11-27, restyled 2026-11-27 after brand/assets review (logo.png, banner.png: blue→cyan speed-lined E mark, bold geometric wordmark, near-black field). Type pairing: single-family Geist (Vercel precedent); palette: custom dark brand-blue (vendor palettes.json not installed — chosen per principles section 2, contrast-checked).
Amended 2026-12-01 (full landing: restyle update gate): the page grows from hero + footer to nav, queue hero, four feature artifacts, how-it-works, CTA, footer grid. Tokens unchanged, so no contrast re-run. Source for every new section is the console's real material (fields editor, entries table, keys manager, embed snippet) and the spec's real limits (20 fields, 8 KB, MIT, free).

## Product
Trade and audience: developers who need a waitlist backend and would rather ship than build one.
Mood words: dark, fast, precise.
The product's own material: the signup request, the field schema, the entries table — plus the brand mark: three speed lines forming an E.
Dark first (audience lives in dark tools; the brand itself is a mark on near-black).

## Choices (each with the product line it follows from)
- Type: one Geist family (fast, precise; Vercel precedent 400–600); display 600 with tight tracking, text 400 with 500 for labels (calm, no bold display); system mono for code/IDs only (real code).
- Color: near-black blue-tinted neutrals do the work (dark brand field); primary button is inverted neutral, near-white on dark (developer-tool convention); one brand blue accent, used rarely: the queue numeral, code highlights, one highlight word (the mark's own blue).
- Layout: one 1200px width; left-aligned section headings with product view to the right or below (precise, scannable); 96–128px section rhythm (calm).
- Hero imagery: the real product — a static join request/response code window on a card surface (developers).
- Brand art: the real lockup, cut from `brand/assets/banner.png` (pure-black bg keyed to transparent): `public/logo-lockup.png` is the header and footer lockup, `public/mark.png` the E-only echo in the CTA and the favicon. Never redrawn, never recolored, never on a light chip.
- Radius family: 8px controls, 12px cards, 20px media (precise and technical; matches `--radius: 0.625rem` scale).
- Motion: almost nothing moves (fast, calm): 150ms hover only; no entrance animation, no background, native scroll; trivially honors reduced motion.

## Tokens
Colors (role: value): background #000000, surface/card #0A0A0A, surface-2 #141414, text #FAFAFA, muted #A1A1A1, border #262626, primary #FAFAFA, primary-text #000000, brand #5EA1FF, danger #F87171, success #4ADE80
Fonts: display Geist 600, text Geist 400/500, mono Geist Mono 400 (all via next/font, self-hosted)
Type scale (px / line-height / weight): xs 12/1.5/500, sm 13/1.5/500, base 16/1.6/400, lg 18/1.6/400, xl 24/1.3/600, 2xl 36/1.15/600, display 64/1.05/600, hero 96/1.0/600 (hero only; letter-spacing -0.03em display+hero, -0.01em xl–2xl)
Spacing scale: 4 8 12 16 24 32 48 64 96 128 (use only these)
Radius: controls 8, cards 12, media 20, pills none
Borders: 1px solid border; shadows: none (borders over surfaces)
Motion: duration 150ms, ease-out for controls; ambient loops 10–20s easeInOut (hero beams, ticker)
Background: `@aceternity/background-beams` (registry), hero only, recolored to brand blues (#22D3EE → #5EA1FF → #2E7CF6); gated by in-view + `prefers-reduced-motion` static fallback. Reason: the beams are the mark's speed lines set loose — waiting lines in motion.
Scroll: native smooth (`scroll-behavior: smooth`, auto under reduced motion)
Palette source: custom from brand mark blue #2E7CF6 (text-safe step #5EA1FF); contrast.mjs pairwise passes
Icons: lucide-react (installed), stroke 2, sizes 16/20, used sparingly (arrows only); no emoji icons ever; logos from the user's own brand/assets

## Layout
Content widths: text 640, page 1200; gutters: desktop 24, phone 16
Shells used: marketing only. Header 64: lockup left, nav (Product, Docs, GitHub) center-left, one primary CTA (Open the console → /console) right; sticky with backdrop blur, hairline bottom border. Footer: quiet dense link grid (Product, Resources, Project columns) plus legal line, never a second hero.
Sections, in order: queue hero, four feature artifacts, how-it-works strip, CTA, footer.
Section rhythm: vertical padding desktop 96, phone 64
Section pattern: left-aligned heading with one claim, product artifact below at full content width; the pattern repeats for all four features and breaks only at the CTA (centered, mark echo).
Density: comfortable

## Components (registry: shadcn base-nova in web/)
Button: default (near-white primary), outline, secondary, ghost, destructive, link; sizes sm/default/lg; one primary per view
Badge: secondary, for the eight field types
Separator: hairline section/footer dividers
Code window: card surface, 1px border, radius 12, Geist Mono 13px, brand blue for method/status lines, static (never typing animation)
Entries preview: plain rows with hairline dividers, position numeral in brand blue
States for every data view: sample data shown is from the spec; empty/loading/error ship with the dashboard
Link: text color, underline on hover; focus-visible 2px brand ring everywhere
Copy: ghost Button writing the real curl to the clipboard (real function, not a demo); queue card rows are static list items, never buttons

## Signature (this project's own)
1. The hero is a waiting line, not a pill: one claim, one sentence, a single primary CTA, then a static queue card (row ordinals in brand blue over reserved example.com addresses, captioned as the shape of the entries view). Nothing to click through except the one CTA.
2. Speed lines once: beam canvas (hero only). No ticker, no counters, no fake terminal.
3. The E mark leads: header lockup, mark.png echo in the CTA, lockup again in the footer. Never redrawn, never recolored.
4. Features are the console's own parts: field-type badges, newest-first rows, key rows, the real join curl. Each artifact ends in a "See it in the console" link to the real route.

## Do / don't (project-specific)
- Do: left-aligned headings, one claim per section, real spec facts only (free, MIT, 20 fields, 8 KB, 8 field types, publishable/secret keys, cursor pagination, CSV export); unknown URLs stay visible [NEED: url] markers (brief-authorized waiver of the copy-tells residue rule), never invented links.
- Don't: centered pill hero, 3-icon feature grid, gradient text or gradient page backgrounds, purple anything, fake terminal, light chips behind the dark mark, invented logos/quotes/numbers/counts; row ordinals are presentation only, never product statistics; no mock demos, no Try-the-demo CTAs.

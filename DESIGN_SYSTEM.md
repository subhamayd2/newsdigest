# News Digest — Design System

The visual contract for News Digest. Every screen — auth, onboarding, settings, the reels feed, cards and dialogs — follows this document before adding a colour, font, radius or component.

**Direction:** a night editor's desk. Warm black ink, newsprint paper, one ember-red editing mark. Expressive serif headlines, quiet sans UI. It should read as a considered daily publication, not a dashboard or an AI demo.

This system was reviewed and rewritten in an unslop pass. The method is by Damir Sokolovsky ([@heydamir](https://x.com/heydamir)) and is licensed CC BY 4.0.

## 1. Principles

1. **One bright object per screen.** The newsprint digest card is where colour and material live. The rest of the screen is quiet ink, paper text and hairline rules.
2. **One scarce accent.** Ember (`--ember`) is only for the brand mark, the story-rail notch, selection/active marks, and the rare live state. It is not a button colour.
3. **Chrome stays ink.** Page backgrounds, cards and borders come from one warm neutral ramp. No radial washes, glows, glass panels, coloured shadows or gradient text.
4. **Editorial type, roman only.** Fraunces for display headlines; Geist for UI, labels and body. No italics for emphasis. No uppercase labels with wide tracking.
5. **No template tells.** No greeting headlines, trailing periods on short labels, decorative watermark glyphs, or page copy that could belong to any SaaS product.
6. **Dark-only for v1.** Tokens live on `:root`; no light theme yet.

## 2. Tokens

Defined in `src/app/globals.css`, consumed through Tailwind/shadcn semantic classes.

### Colour

| Token                  | Value                        | Use                                                 |
| ---------------------- | ---------------------------- | --------------------------------------------------- |
| `--background`         | `#0D0C0B`                    | Page ink canvas                                     |
| `--foreground`         | `#F3EDE2`                    | Primary text on ink                                 |
| `--card`               | `#151311`                    | Raised surfaces, auth side panel, inputs            |
| `--card-foreground`    | `#F3EDE2`                    | Text on cards                                       |
| `--popover`            | `#191614`                    | Menus and floating surfaces                         |
| `--paper`              | `#F3EDE2`                    | Newsprint object (digest card), primary action fill |
| `--paper-foreground`   | `#17120E`                    | Ink text on paper                                   |
| `--ember`              | `#FF5A36`                    | Brand mark, story-rail notch, active states         |
| `--ember-foreground`   | `#1A0B06`                    | Ink on ember                                        |
| `--primary`            | same as `--paper`            | Default button fill                                 |
| `--primary-foreground` | same as `--paper-foreground` | Text on primary buttons                             |
| `--secondary`          | `#201D19`                    | Secondary buttons and quiet fills                   |
| `--muted`              | `#1A1714`                    | Input/quiet surfaces                                |
| `--muted-foreground`   | `#A39B90`                    | Secondary text, labels, metadata                    |
| `--accent`             | `#26221D`                    | Hover/active surface, never a brand colour          |
| `--destructive`        | `#F08A7A`                    | Errors and destructive actions                      |
| `--success`            | `#82C9A0`                    | Success confirmations                               |
| `--warning`            | `#D9B26A`                    | Warnings                                            |
| `--border`             | `rgba(243,237,226,0.10)`     | Hairlines                                           |
| `--input`              | `rgba(243,237,226,0.14)`     | Input borders                                       |
| `--ring`               | `#F3EDE2`                    | Keyboard focus ring                                 |

Rules:

- Three text roles: `foreground`, `muted-foreground`, and `paper-foreground` inside paper objects. Do not invent more tints.
- Accent budget per screen: brand mark + story rail notch + at most one active/selected mark. Primary actions are paper-on-ink, not ember.
- Colour only carries meaning inside semantic states (error/success/warning) and the paper object.
- No hue gradients, coloured glows, radial colour washes, or coloured shadows. A neutral shadow under the paper card is allowed.

### Typography

| Role              | Family     | Tailwind       | Rules                                                                                                 |
| ----------------- | ---------- | -------------- | ----------------------------------------------------------------------------------------------------- |
| Display headlines | Fraunces   | `font-display` | Roman only. Weights 400–500 for headlines. Tight tracking only at 40px+. Never for labels or buttons. |
| UI / body         | Geist Sans | `font-sans`    | 400–500. Buttons and labels use 500.                                                                  |
| Technical/meta    | Geist Mono | `font-mono`    | Optional; tabular figures where data appears.                                                         |

Scale:

- Landing hero: `text-5xl sm:text-6xl xl:text-7xl` display, leading `~0.98`, tracking `-0.025em`.
- Auth page title: `text-4xl sm:text-5xl` display, leading `1.05`, tracking `-0.02em`.
- Card headline: `text-2xl` → 28px at `sm`.
- Body: 15–16px, leading 1.6, muted when supporting.
- Labels: 13px, weight 500, sentence case. Hints/errors: 12–13px.
- Metadata: 12–14px, muted.

Copy rules:

- Sentence case everywhere. No uppercase tracked labels.
- No italic anywhere; no greeting headlines; no trailing periods on headings, labels or buttons.
- One label per action: "Create account", "Sign in", "Send reset link", "Set new password".
- Say what the product is for in plain words; do not invent features, metrics, proof or news facts outside clearly labelled preview content.

### Spacing, layout, shape

- 4px grid; gaps 8 / 12 / 16 / 24 / 32 / 48 / 64.
- Page gutters: 20px mobile, 32px tablet, 48px desktop. Landing auth/hero sections use up to 64px vertical spacing.
- Auth form column: max 26rem. Landing container: max 72rem.
- Mobile screens compose top-down: brand → title block → form → footer link → product preview. No vertically centered dead bands.
- Desktop auth: two equal columns. Left: brand, "Today's edition" label, one statement, the paper digest card. Right: form, vertically centered.
- Landing/placeholder: asymmetric split — text left, digest card right — then supporting notes and a quiet footer. Never a narrow centered stack on desktop.
- Controls/buttons: 36px nav, 44–48px primary; radius 9px (`rounded-lg` with `--radius: 0.5625rem`).
- Cards/panels: radius 16–20px (`rounded-2xl`/`rounded-3xl`).
- Hairline borders, depth from surface steps. No drop shadows except a soft neutral shadow under the paper card.

### Signature and moments

- **Moment:** the newsprint digest card — topic, source, serif headline, summary and key points. It is the product preview on auth and landing screens and the only rich object on the page.
- **Signature:** the story rail — a thin vertical rule with one ember segment marking the current story. Reused beside the digest card, later in the feed progress and onboarding.
- Keep the signature in one place per screen; do not scatter ticks, dots or badges elsewhere.

## 3. Components

### Brand

- Ember square tile with a roman serif "N", 32px, 9px radius.
- "News Digest" wordmark in Fraunces, weight 500, 18px. No italic, no gradient.

### Buttons

- **Primary:** paper fill, ink text, 44–48px on forms, 36px in nav, radius 9px, weight 500. No ember fill.
- **Secondary:** ink surface, hairline border.
- **Outline:** ink with hairline border; used for back links.
- **Ghost:** quiet text actions; "Sign in" in nav is a plain text link, not a pill.
- **Destructive:** destructive tint, only for sign out/delete.
- Named transitions only (`transition-[color,background-color,border-color,opacity,transform]`), one ease-out curve, 120–180ms.
- States: hover surface step, visible paper focus ring, pressed translate 1px, disabled opacity.

### Fields and forms

- Shared `AuthField`: label row (optional accessory link), 48px input, `rounded-lg`, `bg-card`, hairline border, paper text, muted placeholder.
- Focus: paper border + soft paper ring. Invalid: destructive border and `aria-invalid`.
- Hint 12px muted; error 13px destructive; IDs wired via `aria-describedby`.
- Disable inputs and submit while pending.
- Auth forms use `method="post"` and keep the submit button disabled until React has hydrated, so credentials can never fall back to a native GET with query params. Show a short `<noscript>` note instead of an enabled-but-dead form.
- Form-level errors use `AuthAlert` error; success states use its success tone and `role="status"`.
- No toast for auth validation.

### Links

- Inline links: `authLinkClassName` — paper text, quiet underline, underline strengthens on hover. No colour shift to ember.
- Header "Sign in" is a plain muted text link beside the one primary "Create account" button.

### Account menu

- Trigger: 36px paper avatar with ink initials (Geist, 500). No ember avatar.
- Menu: `bg-popover`, hairline, 9px radius, 256px wide; label with name and email; Settings; destructive Sign out.
- Icons from lucide, 16px, inherit text colour, 8px gap.

### Digest preview card

- Paper card (`bg-paper text-paper-foreground`), `rounded-2xl`, 20–24px padding, soft neutral shadow.
- Top row: topic and "Edition preview" in 12px ink at 55%; no pills.
- Headline in Fraunces 24–28px; summary 14px ink at 70%; 3 key-point bullets below a hairline.
- Story rail sits outside the card, to its left: 3px track in paper at 15%, one ember segment. No other accents inside the card.
- Static preview: do not add fake clickable controls. Label preview content honestly ("Edition preview").

### Auth screens

- Desktop: left ink panel with brand, label, statement and digest card; right form column on the ink background. No card wrapper around the form, no watermark, no radial wash.
- Mobile: brand, title block, form, footer link, then the digest card below a hairline with "Today's edition" label. Top-aligned, not centered with dead space.
- Titles name the page: "Sign in", "Create account", "Reset password", "Choose a new password". Descriptions are one sentence.

### Topic picker (onboarding and settings)

- Intro block on the left (label, display title, one or two sentences); the topic list on the right. Both pages use the same `max-w-6xl` container and page gutters as the landing page.
- Each topic is an ink card (`bg-card`, hairline border, 16px radius) with a 16px paper checkbox at the left, topic name and description, and a 40px expand button with a chevron. A selected topic shows "All subtopics" or "N of M subtopics"; a partly selected topic uses the indeterminate dash.
- Subtopics sit inside a hidden fieldset on a hairline below the topic header, laid out in two columns from `sm` up. Each row has its own checkbox, name and one-line description. No per-topic apply button.
- A fixed bottom action bar carries the quiet count (`N of 5 selected`), a one-line helper, and the single paper primary action ("Continue" on onboarding, "Save changes" in settings). It has an ink background and a top hairline, never a shadow or glass blur. Reserve page bottom padding so the bar never covers the last row.
- Copy is sentence case, no ember in the picker, and during onboarding the sixth topic is visibly disabled at the five-topic limit. Settings has no 5-topic cap ("N selected", "Choose as many topics as you like."). Touch targets stay at least 40px.

### Landing and placeholder screens

- App header across a max-w-6xl container. Hero split: product statement left, digest card right; on mobile the card follows the text.
- Supporting notes follow as a simple three-column hairline list ("How it reads"), no icons or numbered ember markers.
- Placeholders use a quiet "Coming soon" label, page name, one sentence, an outline "Back to home" link, and the same digest card. No internal milestone codes.

### Feed cards (M5)

- Full-bleed image with a bottom ink gradient; text sits on the gradient, never a white card over the image.
- Headline in Fraunces roman; TLDR in Geist; key points as a semantic list.
- Save active state may use ember; resting icon actions are paper at 80%. Story rail can become the scroll/position indicator.

## 4. Motion

- One ease-out curve: `cubic-bezier(0.22, 1, 0.36, 1)`.
- Hover/focus/press 120–180ms; menu enter 160–220ms; content enter 300–500ms, one short fade/rise only if used.
- No looping pulses, glows, parallax, hover scale on cards, or `transition-all`.
- Animate colour, background, border, opacity and transform only.

## 5. Accessibility

- Body text contrast ≥ 4.5:1; large display or ember on ink ≥ 3:1; primary button ink on paper is high contrast.
- Visible focus ring everywhere; never remove outline without replacement.
- Every control has an accessible name; decorative marks are `aria-hidden`.
- Inputs have labels, autocomplete and wired hint/error text.
- Story rail is decorative (`aria-hidden`); preview card is labelled as a figure.
- Respect `prefers-reduced-motion` for scroll/transition-driven behaviour.
- Touch targets ≥ 44px on primary flows.

## 6. Implementation map

| Concern                  | File                                                              |
| ------------------------ | ----------------------------------------------------------------- |
| Tokens, base styles      | `src/app/globals.css`                                             |
| Fonts                    | `src/app/layout.tsx`                                              |
| Brand                    | `src/components/layout/brand.tsx`                                 |
| Auth shell               | `src/components/auth/auth-shell.tsx`                              |
| Auth field / alert       | `src/components/auth/auth-field.tsx`, `auth-alert.tsx`            |
| Digest card + story rail | `src/components/digest/digest-preview-card.tsx`, `story-rail.tsx` |
| Header + account menu    | `src/components/layout/app-header.tsx`, `account-menu.tsx`        |
| Topic picker             | `src/components/topics/topic-picker.tsx`                          |
| Preference rules/actions | `src/lib/preferences/selection.ts`, `actions.ts`, `server.ts`     |
| Active taxonomy          | `src/lib/taxonomy/queries.ts`                                     |
| Landing / placeholders   | `src/app/page.tsx`, `src/components/layout/coming-soon-page.tsx`  |
| Controls                 | `src/components/ui/*` (restyled via tokens)                       |

## 7. Do / Don't

- Do use the paper digest card as the one bright object; don't spread ember over buttons, eyebrows, avatars or decorative dots.
- Do use Fraunces roman for headlines and Geist for UI; don't use italic or display serif in labels.
- Do keep copy plain, sentence case, no final periods on short strings; don't add greeting headlines or internal milestone codes to user-facing copy.
- Do keep backgrounds ink, borders hairline and controls rounded-lg; don't add radial washes, watermarks, glass, gradients or coloured shadows.
- Do compose mobile top-down with no dead bands; don't vertically center a short form in a tall viewport.
- Do name transitions and respect reduced motion; don't use `transition-all` or looping motion.

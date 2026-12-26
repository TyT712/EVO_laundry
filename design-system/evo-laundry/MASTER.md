# Design System Master File

> **LOGIC:** When building a specific page, first check `design-system/pages/[page-name].md`.
> If that file exists, its rules **override** this Master file.
> If not, strictly follow the rules below.

---

**Project:** EVO Laundry
**Generated:** 2026-12-03 07:23:17
**Category:** Analytics Dashboard
**Design Dials:** Variance 6/10 (Balanced / Modern) | Density 7/10 (Standard)

---

## Global Rules

### Color Palette (Arctic Mist & Royal Cobalt — WCAG 2.2 AA)

| Role | Hex | CSS / Tailwind Token |
|------|-----|--------------|
| Primary | `#0369A1` | `--color-primary` / `bg-primary` |
| Primary Hover | `#075985` | `--color-primary-hover` / `bg-primary-hover` |
| On Primary | `#FFFFFF` | — |
| Primary Soft | `#E0F2FE` | `--color-primary-soft` / `bg-primary-soft` |
| Cyan Accent / Ink | `#06B6D4` / `#0E7490` | `--color-cyan-accent` / `--color-cyan-ink` |
| Emerald Ink (Success) | `#047857` | `--color-emerald-ink` |
| Amber Ink (Warning) | `#B45309` | `--color-amber-ink` |
| Danger Ink (Destructive) | `#BE123C` | `--color-danger-ink` |
| Canvas (Background) | `#EEF4FA` | `--color-canvas` / `bg-canvas` |
| Surface (Card) | `#FFFFFF` | `--color-surface` / `bg-surface` |
| Surface Subtle | `#F5F9FD` | `--color-surface-subtle` / `bg-surface-subtle` |
| Foreground (Ink) | `#0F172A` | `--color-ink` / `text-ink` |
| Muted Foreground | `#475569` | `--color-muted-foreground` |
| Border Subtle / Soft | `#D8E4F0` / `#E6EFF8` | `--color-border-subtle` / `--color-border-soft` |
| Ring | `#0369A1` | `--color-ring` |

**Color Notes:** Arctic Mist canvas (`#EEF4FA`) + Royal Cobalt primary (`#0369A1`, 5.93:1 on white) + Cyan Studio accent (`#0E7490` ink, `#06B6D4` decorative/chart highlights).

### Typography

- **Body & UI Font:** Be Vietnam Pro
- **Numeric & Monospace Font (`.font-data`):** JetBrains Mono (`tabular-nums`)
- **Mood:** crisp studio POS, data-dense analytics, high legibility
- **Google Fonts:** [Be Vietnam Pro + JetBrains Mono](https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400&family=JetBrains+Mono:wght@400;500;600;700&display=swap)

### Spacing Variables

*Density: 7/10 — Standard*

| Token | Value | Usage |
|-------|-------|-------|
| `--space-xs` | `4px` / `0.25rem` | Tight gaps |
| `--space-sm` | `8px` / `0.5rem` | Icon gaps, inline spacing |
| `--space-md` | `16px` / `1rem` | Standard padding |
| `--space-lg` | `24px` / `1.5rem` | Section padding |
| `--space-xl` | `32px` / `2rem` | Large gaps |
| `--space-2xl` | `48px` / `3rem` | Section margins |
| `--space-3xl` | `64px` / `4rem` | Hero padding |

### Shadow Depths

| Level | Value | Usage |
|-------|-------|-------|
| `--shadow-sm` | `0 1px 2px rgba(0,0,0,0.05)` | Subtle lift |
| `--shadow-md` | `0 4px 6px rgba(0,0,0,0.1)` | Cards, buttons |
| `--shadow-lg` | `0 10px 15px rgba(0,0,0,0.1)` | Modals, dropdowns |
| `--shadow-xl` | `0 20px 25px rgba(0,0,0,0.15)` | Hero images, featured cards |

---

## Component Specs

### Buttons

```css
/* Primary Button (.evo-btn-primary) */
.evo-btn-primary {
  background: #0369A1;
  color: #FFFFFF;
  padding: 8px 16px;
  border-radius: 12px;
  font-weight: 600;
  transition: background-color 150ms ease;
  cursor: pointer;
}

.evo-btn-primary:hover {
  background: #075985;
}

/* Secondary Button (.evo-btn-secondary) */
.evo-btn-secondary {
  background: #FFFFFF;
  color: #334155;
  border: 1px solid #D8E4F0;
  padding: 8px 14px;
  border-radius: 12px;
  font-weight: 600;
  transition: background-color 150ms ease, color 150ms ease;
  cursor: pointer;
}
```

### Cards

```css
.evo-card {
  background: #FFFFFF;
  border: 1px solid #D8E4F0;
  border-radius: 16px;
  box-shadow: 0 1px 2px rgba(12, 74, 110, 0.05);
}
```

### Inputs

```css
.evo-input {
  padding: 8px 12px;
  border: 1px solid #CBD5E1;
  background: #F5F9FD;
  border-radius: 12px;
  font-size: 16px; /* >=16px on mobile to prevent iOS auto-zoom, 14px on sm+ */
  color: #0F172A;
}

.evo-input:focus {
  border-color: #0369A1;
  background: #FFFFFF;
  outline: none;
  box-shadow: 0 0 0 2px rgba(3, 105, 161, 0.3);
}
```

### Modals

```css
.modal-overlay {
  background: rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(4px);
}

.modal {
  background: white;
  border-radius: 16px;
  padding: 32px;
  box-shadow: var(--shadow-xl);
  max-width: 500px;
  width: 90%;
}
```

---

## Style Guidelines

**Style:** Data-Dense Dashboard

**Keywords:** Multiple charts/widgets, data tables, KPI cards, minimal padding, grid layout, space-efficient, maximum data visibility

**Best For:** Business intelligence dashboards, financial analytics, enterprise reporting, operational dashboards, data warehousing

**Key Effects:** Hover tooltips, chart zoom on click, row highlighting on hover, smooth filter animations, data loading spinners

### Page Pattern

**Pattern Name:** Enterprise Gateway

- **Conversion Strategy:** Path selection (I am a...). Mega menu navigation. Trust signals prominent. Provide pause/stop for video and rotating logos; stop on focus and reduced motion. Logo carousel controls must be keyboard operable; pause moving media offscreen/hidden and render a static final state under reduced motion.
- **CTA Placement:** Contact Sales (Primary) + Login (Secondary)
- **Section Order:** Hero (Video/Mission) > Solutions by Industry > Solutions by Role > Client Logos > Contact Sales

---

## Anti-Patterns (Do NOT Use)

- ❌ Ornate design
- ❌ No filtering

### Additional Forbidden Patterns

- ❌ **Emojis as icons** — Use SVG icons (Heroicons, Lucide, Simple Icons)
- ❌ **Missing cursor:pointer** — All clickable elements must have cursor:pointer
- ❌ **Layout-shifting hovers** — Avoid scale transforms that shift layout
- ❌ **Low contrast text** — Maintain 4.5:1 minimum contrast ratio
- ❌ **Instant state changes** — Always use transitions (150-300ms)
- ❌ **Invisible focus states** — Focus states must be visible for a11y

---

## Pre-Delivery Checklist

Before delivering any UI code, verify:

- [ ] No emojis used as icons (use SVG instead)
- [ ] All icons from consistent icon set (Heroicons/Lucide)
- [ ] `cursor-pointer` on all clickable elements
- [ ] Hover states with smooth transitions (150-300ms)
- [ ] Light mode: text contrast 4.5:1 minimum
- [ ] Focus states visible for keyboard navigation
- [ ] `prefers-reduced-motion` respected
- [ ] Responsive: 375px, 768px, 1024px, 1440px
- [ ] No content hidden behind fixed navbars
- [ ] No horizontal scroll on mobile

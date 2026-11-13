# ADR 0071: Phone navigation moves to a bottom tab bar

Date: 2026-11-13 · Status: Accepted (owner chose the tab bar over shrinking or a menu)

Adding Photos made five main pages. At phone width (≤720 px) the top row was already set at 0.58rem (about 9 px) and scrolled sideways, so Calendar fell off-screen. Shrinking further would drop below a readable, tappable size; a menu hides every page behind an extra tap.

Decision: on phones the five pages (Closet, Compose, Model, Photos, Calendar) sit in a fixed bottom tab bar with an icon and a short label each. The current page is shown by ink colour and a short bar that slides between tabs. The top keeps the logo and the account control. Wider screens are unchanged.

`--tab-bar-height` (0 on wide screens; 58 px plus the home-indicator inset on phones) keeps content clear: the shell pads its bottom by it, the Closet's full-height view subtracts it, and fixed bottom elements (Closet's demo notice and add button, toasts) sit above it.

Limits: five tabs is the practical maximum; a sixth main page would need a "More" tab or a menu. Pages that later add fixed bottom controls must offset them by `--tab-bar-height`.

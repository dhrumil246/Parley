# Parley design: Plan review

Each summit reads like a pull request against the team plan.

- **Color:** Restrained. Atlassian design tokens with fallbacks (`--ds-*`), so light and dark follow Jira. One accent (brand bold blue) for primary actions, selection and the active tab. Green and red only for diff signs and risk; yellow only for "needs review" and warnings. Team identity is an 8px dot from the categorical chart tokens. No side-stripe borders.
- **Type:** system UI stack, 14/20 body, 12 for meta, 16 and 20 for headings. Monospace only for issue and project keys, diff signs and round numbers.
- **Layout:** top bar (wordmark, tabs with counts, token budget). Review and Decisions are list pane (sunken, 280–340px) + detail pane (max 920px). Forecast and Settings are single column.
- **Components:** pills for state (neutral, info, attention, success, danger); 32px buttons with one vocabulary; chips with remove for key pickers; tables with 1px rules; the review box (checks list + approve bar) sits above the tabs so the action is visible without scrolling.
- **Motion:** only state: a breathing "negotiating" note and skeleton loaders, both off under reduced motion.

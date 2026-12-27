# Registry patches

Changes made on top of registry code in `components/ui` and `components/reui`. Re-apply each one after a sync with `bunx shadcn@latest add <name> --overwrite`.

| File                                                      | Patch                                                                          | Reason                                                                                    |
| --------------------------------------------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| `reui/event-calendar/event-calendar-lib.tsx`              | `eslint-disable-next-line no-unmodified-loop-condition` above the `while` loop | Loop body advances `cursor`; the lint rule flags `isZeroLength`.                          |
| `reui/gantt/gantt-recurrence.tsx`                         | `eslint-disable-next-line no-unmodified-loop-condition` above the `for` loop   | Two-pass loop; the lint rule flags `canFastForward`.                                      |
| `hooks/use-highlighted-code.ts`                           | `eslint-disable-next-line promise/always-return` above `.then()`               | Callback only sets state.                                                                 |
| `ui/scroll-area.tsx`                                      | Removed `import * as React from 'react'`                                       | Unused import fails `tsc` (TS6133).                                                       |
| `hooks/use-mobile.ts`                                     | Project version kept; the registry version is not used                         | Registry calls `setState` in an effect and fails `react/set-state-in-effect`.             |
| `ui/button.tsx`                                           | `destructive` variant uses `destructive-soft` tokens                           | Contrast 7.6:1 light / 14.8:1 dark, registry tokens give 4.0:1 / 2.5:1.                   |
| `ui/button.tsx`                                           | Adds `data-variant={variant}` on the root                                      | `styles.css` exempts link buttons from the 44px coarse-pointer rule.                      |
| `components/ikki/resource-grid.tsx` (not a registry file) | Renders `PageError` instead of `DataGrid` when `isError` is set                | Registry DataGrid no longer accepts `isError`, `errorTitle`, `errorMessage` or `onRetry`. |

Custom components that are not registry items and must be kept on sync: `ui/dialog-form.tsx`, `ui/number-input-group.tsx`.

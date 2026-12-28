# components/ikki

Project-specific component variants. Build them as wrappers around the registry components in `components/ui` and `components/reui`. Do not copy registry code into this folder and do not edit the registry files.

Example: a dense table toolbar built on `ui/button` and `ui/input-group`.

Patches on top of registry code are listed in `PATCHES.md`. Re-apply them after every registry sync.

## Components

Import from `@/components/ikki`. Files in `components/shared` import the ikki file directly (`@/components/ikki/page-header`) so they do not pull the app shell in.

| Component                                                                            | File                               | Wraps                                                                    |
| ------------------------------------------------------------------------------------ | ---------------------------------- | ------------------------------------------------------------------------ |
| `AppShell` (`AppSidebar`, `AppHeader`, nav; `sidebarTone` `dark` default or `theme`) | `app-shell/`                       | `ui/sidebar`, `ui/breadcrumb`, `ui/dropdown-menu`, `ui/avatar`, `ui/kbd` |
| `NotificationsMenu`                                                                  | `app-shell/notifications-menu.tsx` | `ui/popover`, `ui/button`, `reui/icon-tile`, `ui/skeleton`, `EmptyState` |
| `CommandMenu`, `useCommandShortcut`                                                  | `command-menu.tsx`                 | `ui/command` (`CommandDialog`)                                           |
| `PageHeader`                                                                         | `page-header.tsx`                  | `ui/badge` (count)                                                       |
| `EmptyState` (`first-run`, `no-results`)                                             | `empty-state.tsx`                  | `ui/empty`, `reui/icon-tile`                                             |
| `ResourceGrid`                                                                       | `resource-grid.tsx`                | `reui/data-grid`, `ui/tabs`                                              |
| `KpiStrip`, `KpiTile` (trend, sparkline)                                             | `kpi-strip.tsx`                    | `ui/card`, `ui/button`, `ui/skeleton`, `ui/chart`                        |
| `RecordSheet`                                                                        | `record-sheet.tsx`                 | `ui/sheet`, `ui/tabs`                                                    |
| `StatusFlow`                                                                         | `status-flow.tsx`                  | `reui/stepper`                                                           |
| `SettingsGroup`, `SettingsRow`                                                       | `settings-row.tsx`                 | nothing (native `dl`, 12rem label column)                                |

Every export is shown on a `/design-system` page.

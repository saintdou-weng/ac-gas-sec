# Monday inspection summaries / 每週一巡檢摘要

Status: frontend defaults and scheduled URL support implemented; **scheduler activation is pending in the existing authenticated dispatch environment**. This document does not install a GAS trigger or create a second scheduler.

- Time zone: Asia/Phnom_Penh.
- Run once each Monday, at the existing scheduler's Monday run time. If no time was previously configured, use 09:00 local time.
- Reporting period: preceding Monday through Sunday (not current week).
- Language: English + Khmer.
- Keep each module's existing configured Telegram destination; do not change chat IDs.
- Cleaning must retain its configured authorized sender; do not invent a sender or bypass validation.
- Sync/validate the requested period before sending. Do not send an empty or stale report as a successful inspection. Report a blocked job separately.
- One successful send per module / previous-week Monday / destination. Check existing scheduler receipts before triggering a send. A timeout after sending is an uncertain result, not permission to resend.
- Do not include routine daily photos solely for the weekly run; preserve the module's existing summary chart and exception handling.
- Keep existing daily/monthly schedules and all other modules unchanged.

## Existing front-end dispatch contract

Compute `week` as the ISO date of the previous Monday in Cambodia time. Example on Monday 2026-12-14: `2026-12-07`, covering 2026-12-07 through 2026-12-13.

| Module | Page | Language parameter |
|---|---|---|
| Cleaning | https://saintdou-weng.github.io/ac-gascheck/ac_gascheck_cleaning_v2.html | km (existing English + Khmer report mode) |
| CCTV | https://saintdou-weng.github.io/ac-gas-sec/ac_sec_cctv_v2.html | enkm (English + Khmer) |
| Temperature | https://saintdou-weng.github.io/ac-gascheck/ac_gascheck_temperature_v2.html | km (existing English + Khmer report mode) |

Use existing query parameters `tg=summary&ptype=week&period=<week>&lang=<language>`. Preview first in the authorized browser session. Only the existing authorized scheduler should append `autosend=1`. Wait for `window.__AC_AUTOSEND` and the existing delivery verification / receipt; retain failures for reconciliation. A frontend preview is not evidence of Telegram delivery.

No send has been performed by this change. Do not create a duplicate schedule if a Monday job already exists.

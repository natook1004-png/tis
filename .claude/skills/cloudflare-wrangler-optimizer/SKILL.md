---
name: cloudflare-wrangler-optimizer
description: Audit and optimize Cloudflare Workers configurations (wrangler.toml and wrangler.jsonc), bindings, cron triggers, compatibility dates, and secret boundaries across dogubox, tis, and younghak-ai. Use when reviewing Wrangler configs, bindings, cron schedules, or deployment settings.
---
# cloudflare-wrangler-optimizer

Review Cloudflare Workers configurations (`wrangler.toml` and `wrangler.jsonc`) across `dogubox`, `tis`, and `younghak-ai`.

## Steps

1. Check compatibility dates, Node.js compatibility flags, KV/D1/R2 bindings, and triggers.
2. Verify account-wide Cloudflare Free Plan limit of 5 cron triggers (`dogubox 1 + younghak-ai 3 + tis 1`). Never exceed 5 total crons without consolidating existing schedules.
3. Ensure secrets are never placed in plaintext `[vars]` and cron expressions are converted from KST (`UTC+9`) to UTC explicitly.

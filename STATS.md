# Site statistics

The site has one page counter, and it belongs to the site itself — no third-party
analytics, no cookies, no IP addresses.

- Page: `/#/stats` (also linked in the sidebar and the footer).
- Counter API: `https://jellykit-tools-f4kptn.freebuff.site/api/{hit,stats}`,
  served by `worker.js` from a D1 database bound as `DB`.

## What is recorded

| Table     | Columns                          | Meaning                                      |
|-----------|----------------------------------|----------------------------------------------|
| `hits`    | `day`, `path`, `views`           | views per UTC day per page, one row each      |
| `devices` | `day`, `id`                      | distinct browsers per day (hashed, daily)     |

`path` is the route the visitor opened (`#/`, `#/t/json-formatter`, …). The device
id is a random string made in the browser, stored in `localStorage`, and hashed
together with the date on the server, so yesterday's hash cannot be linked to
today's. Clearing browser storage starts a new id. Nothing else is stored.

## Endpoints

- `POST /api/hit` — `{ "path": "#/", "vid": "<random>" }` → `{ "ok": true }`
- `GET /api/stats?days=30` — totals, a per-day series, the top pages, and the
  busiest day. `days` accepts 1–180.

Both are CORS-restricted to `arpitgoswami.github.io` and the site's own
`freebuff.site` origin; a foreign `Origin` gets a 403. A same-origin GET carries no
`Origin` header and is allowed, since only browsers can read the response anyway.

## Limits

The free hosting tier allows 200,000 requests and 200,000 database writes per
month. Each page view is two writes (one `hits` upsert, one `devices` insert), so
the counter comfortably handles tens of thousands of visits a month.

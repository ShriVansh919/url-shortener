# 🔗 AeroLink — URL Shortener with Analytics

A lightweight, self-hosted URL shortener with a clean dashboard, custom aliases, and click tracking. Built with Express and designed for local or LAN deployment with zero external database dependencies.

## Features

- Shorten long URLs with optional custom aliases and titles
- Redirect handler with click metadata capture (user agent, referrer, timestamp)
- Dashboard for managing all links with search, copy, open, and delete
- Click statistics per link with daily totals and top-link ranking
- Atomic file-based persistence (`db.json`) — no database server required
- Auto-prefixes `http://` when scheme is omitted
- Mobile-friendly responsive UI
- LAN-friendly: run it anywhere Node.js is available

## Quick Start

```bash
# Install dependencies
npm install

# Start the server
npm start

# Or use the helper script
./start.sh
```

The app will be available at `http://localhost:5000`.

## Tech Stack

- **Backend:** Express.js + Node.js
- **Storage:** File-based JSON with in-memory cache
- **Frontend:** Vanilla HTML/CSS/JS (served statically)
- **Data integrity:** Atomic writes via temp-file swap

## API Reference

### `POST /api/shorten`
Create a short link.

**Request body:**
| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `longUrl` | string | Yes | The URL to shorten |
| `customCode` | string | No | Preferred short code (must be unique) |
| `title` | string | No | Human-readable label for the link |

**Validation:**
- Rejects invalid HTTP/HTTPS URLs
- Rejects duplicate custom aliases
- Auto-normalizes stored URLs via the `URL` parser

**Response:**
```json
{
  "id": "uuid",
  "shortCode": "abc123",
  "longUrl": "https://example.com",
  "title": "My Link",
  "createdAt": "2026-01-01T00:00:00.000Z",
  "shortUrl": "http://localhost:5000/abc123"
}
```

### `GET /api/urls`
Returns all saved links with computed click totals, sorted newest first.

### `DELETE /api/urls/:id`
Deletes a link and all associated click records.

### `GET /:shortCode`
Redirects to the original URL and records click metadata.

## Data Model

**URL record:** `id`, `shortCode`, `longUrl`, `title`, `createdAt`

**Click record:** `id`, `urlId`, `clickedAt`, `userAgent`, `referrer`, `browser`, `platform`, `ipAddress`

Click totals are computed from click records on each request.

## Dashboard Features

- Search by title, short code, or destination URL
- Copy short URL to clipboard
- Open link in a new tab
- Delete with confirmation
- Stats cards: total links, total clicks, today's clicks, top link

## Operational Notes

- `db.json` is created automatically on first run
- Deleting `db.json` resets all data
- Intended for local or LAN usage
- Server listens on `PORT` env var or defaults to `5000`

## License

MIT

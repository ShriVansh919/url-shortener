# AeroLink V2 Detailed Specification

## Overview
AeroLink V2 is a lightweight URL shortener with a clean dashboard, link management, and click tracking.

## Scope
This app includes:
- URL creation and redirection
- link management from a dashboard
- local/LAN-friendly deployment

## Features
- Shorten long URLs
- Optional custom aliases
- Optional titles for saved links
- Link directory with search, copy, open, and delete actions
- Total click counts per link

## Project Files
- `server.js`: Express API and redirect handler
- `public/index.html`: dashboard markup
- `public/app.js`: browser logic
- `public/style.css`: visual styling
- `start.sh`: startup helper script
- `db.json`: generated storage file

## Folder Layout
- `public/` contains everything served to the browser
- `server.js` is the runtime entrypoint
- `db.json` is created automatically and should be treated as app data
- `node_modules/` is dependency output and should not be edited manually

## Backend Summary
- Serves the frontend from `public/`
- Persists URLs and click events to `db.json`
- Generates unique short codes when no alias is provided
- Redirects `/<shortCode>` to the original URL
- Records click metadata on each redirect
- Uses a memory cache for fast reads and writes
- Writes the database atomically through a temp file swap

## API Reference

### `POST /api/shorten`
Creates a short link.

Request body:
- `longUrl` required
- `customCode` optional
- `title` optional

Validation:
- Requires a valid `http` or `https` URL
- Rejects invalid custom aliases
- Rejects duplicate aliases
- Auto-prefixes `http://` when the user omits a scheme
- Normalizes the stored URL using the `URL` parser

Response fields:
- `id`
- `shortCode`
- `longUrl`
- `title`
- `createdAt`
- `shortUrl`

### `GET /api/urls`
Returns all saved links with click totals.

Response behavior:
- Sorted newest first
- Each item includes a computed public short URL

### `DELETE /api/urls/:id`
Deletes a link and its click history.

Side effects:
- Removes the URL record
- Removes every click record that references the URL

## Data Model

### URL record
- `id`
- `shortCode`
- `longUrl`
- `title`
- `createdAt`

### Click record
- `id`
- `urlId`
- `clickedAt`
- `userAgent`
- `referrer`
- `browser`
- `platform`
- `ipAddress`

### Derived values
- Click totals are computed from click records
- Referrer hostnames are normalized for reporting
- Browser/platform values come from user-agent parsing

## Frontend Notes
- The dashboard refreshes link data after create and delete actions
- Search matches title, short code, and destination URL
- User-controlled link data is escaped before rendering
- External libraries are loaded from a CDN for icons only
- Link actions use `onclick` handlers with JSON-encoded values to avoid string breaking

## UI Sections
- Header: brand only
- Main area: shorten form, stats cards, and link directory
- No RAM, LAN, or server metrics panels
- No analytics or QR modal overlays

## Run Instructions
- Install dependencies: `npm install`
- Start the app: `npm start`
- Optional helper: `./start.sh`

## Development Notes
- The app expects Node.js and npm to be installed locally
- The server listens on `PORT` or defaults to `5000`
- The app is designed for desktop and mobile browsers
- If `db.json` is deleted, it will be recreated empty on startup

## Operational Notes
- `db.json` is created automatically if missing
- The app is intended for local or LAN usage
- External CDN assets are used for icons

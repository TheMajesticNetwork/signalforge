# SignalForge

SignalForge is a Next.js app that turns a single idea into a complete social content kit using the Anthropic API.

## Features (MVP)

- Input fields for:
  - Idea / topic (required)
  - Audience (optional)
  - Tone (optional)
- Generates:
  - 1 long-form post (LinkedIn style)
  - 3 short-form posts (X/Threads style)
  - 5 hooks
  - 10 title ideas
  - 1 CTA set (3 CTAs)
- Copy-to-clipboard per section
- Local generation history stored in `data/history.json`
- Health endpoint for Cloudron: `GET /api/health`

## Stack

- Next.js (App Router)
- TypeScript
- Tailwind CSS
- Anthropic SDK (`@anthropic-ai/sdk`)

## Required Environment Variables

- `ANTHROPIC_API_KEY` (required)
- `PORT` (optional, defaults to `3000`)

Copy `.env.example` to `.env.local` for local dev:

```bash
cp .env.example .env.local
```

## Local Development

```bash
npm install
npm run dev
```

Build and run production:

```bash
npm run build
npm run start -- -H 0.0.0.0 -p 3000
```

## Cloudron Packaging

This repo includes:

- `CloudronManifest.json`
- `Dockerfile`

### Build Cloudron app image

```bash
cloudron build
```

### Install on Cloudron

```bash
cloudron install --image <built-image-id> --app signalforge
```

If your Cloudron setup requires env injection at install time, ensure `ANTHROPIC_API_KEY` is set in the app's environment settings.

## API Routes

- `POST /api/generate` - generate content
- `GET /api/history` - read local history
- `GET /api/health` - health check

## Repo

Intended GitHub repository: `https://github.com/TheMajesticNetwork/signalforge`

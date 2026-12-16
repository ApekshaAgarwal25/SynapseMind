# SynapseMind - Chrome Extension for Instant Summaries & Mind Maps

SynapseMind is a Chrome extension that turns any text you select on a webpage into an AI-generated summary or an interactive mind map, powered by Google's Gemini API through a FastAPI backend.

> Originally built as a team hackathon project (original repo: [khushal22042006/SynapseMind](https://github.com/khushal22042006/SynapseMind)). This fork has been independently extended and maintained by Apeksha Agarwal - see [Development History](#development-history) for individual contributions.

## Features

- Select text on any page, then right-click and choose **Generate with SynapseMind**
- Three summary levels: **quick**, **detailed** and **academic**
- Hierarchical **mind map** generated from the selected text and rendered with `reactflow`
- **Copy** summaries and **export** them as `.txt`; export mind maps as `.json`
- **History** of past summaries and mind maps, stored locally in your browser
- Handles roughly 1,000 words (about 8,000 tokens) of selected text per request

## Screenshots

| Summary | Mind map |
|---|---|
| ![Summary](docs/screenshots/summary.png) | ![Mind map](docs/screenshots/mindmap.png) |

## Architecture

```
SynapseMind/
├── chrome-extension/        # React + Vite + Tailwind, Manifest V3
│   ├── src/popup/           # Popup UI (summary, mind map, history views)
│   ├── src/content/         # Content script: captures text selection
│   ├── src/background/      # Service worker: right-click menu
│   ├── src/utils/           # API client, storage helpers
│   └── manifest.json
└── backend/                 # FastAPI server
    ├── main.py              # Endpoints: /api/summary, /api/mindmap, /health, /api/usage
    ├── config.py
    ├── services/
    │   └── gemini_service.py   # Gemini integration, caching, rate limiting, fallbacks
    ├── test_gemini.py       # Manual script to check the Gemini connection
    ├── Procfile, runtime.txt   # Deployment config
    └── requirements.txt
```

**Flow:** content script captures your selection -> popup sends it to the FastAPI backend -> backend calls Google's Gemini API (`gemini-3.5-flash-lite` by default) and returns a summary or a nodes-and-edges structure -> the popup renders it.

## Tech Stack

| Layer | Technology |
|---|---|
| Extension | React 18, Vite, Tailwind CSS, Chrome Manifest V3 |
| Mind map rendering | reactflow |
| Backend | FastAPI, Pydantic, Uvicorn |
| AI | Google Gemini API (`google-genai` SDK) |

## Setup

### 1. Backend

```bash
cd backend
python -m venv venv && source venv/bin/activate   # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                              # then add your GEMINI_API_KEY
                                                  # optional: GEMINI_MODEL=<model name> to change the model
uvicorn main:app --reload --port 8000
```

Check it is running at http://localhost:8000/health

### 2. Chrome extension

```bash
cd chrome-extension
npm install
npm run build
```

By default the extension talks to a backend on `http://localhost:8000`. To use a deployed backend, copy `.env.example` to `.env`, set `VITE_API_URL`, and rebuild.

Load it in Chrome:
1. Open `chrome://extensions` and turn on **Developer mode**
2. Click **Load unpacked** and select the `chrome-extension/dist` folder
3. Select text on any page, right-click, and choose **Generate with SynapseMind**

## Limitations

- The extension needs a running backend (local by default) with your own Gemini API key
- One text selection at a time, up to about 1,000 words
- The backend cache is in-memory and resets on restart
- CORS is open (`*`) for development and should be restricted before a public deployment

## Privacy

History is stored locally in your browser. Selected text is sent to the backend and on to the Gemini API only to generate your result. See [PRIVACY.md](PRIVACY.md).

## Development History

- **Hackathon (team project):** initial MVP - extension shell, popup UI, first summarisation flow
- **Post-hackathon (individual work on this fork):**
  - **Backend:** migrated from the deprecated `google-generativeai` library to the `google-genai` SDK; moved to a configurable current Gemini model (`GEMINI_MODEL`); fixed the 60-second rate-limit wait that also blocked `/health`; fixed a `NameError` in the summary fallback and removed duplicate dead functions
  - **Extension:** rewrote the mind map view as real source code with a layout that always fits (the earlier version existed only in the compiled build and was cut off); fixed the content script, which was never executing; fixed "Clear Cache" deleting saved history; replaced silent fake "AI" fallback output with clear error messages
  - **Security and repo hygiene:** removed a hardcoded API key from a test script, corrected `.gitignore`, removed committed build output, made the build script cross-platform, added a separate `PRIVACY.md`
  - **Documentation:** rewrote the README with setup steps, architecture and limitations

## Author

**Apeksha Agarwal** - 3rd-year B.Tech (AI & ML), BIT Mesra - [GitHub](https://github.com/ApekshaAgarwal25)

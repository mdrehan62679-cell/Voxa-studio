# Voxa Voice Studio

Free ElevenLabs-style voice studio with an Android app, Urdu/Hindi/Ultron voices, an ElevenLabs-compatible API and AI video dubbing.

```
web/      Next.js app + API (text to speech, dialogue, cloning, voices, dubbing UI, /v1 API)
worker/   Python dubbing worker (yt-dlp, Whisper, speaker detection, Demucs, TTS, ffmpeg)
mobile/   Capacitor Android shell; GitHub Actions builds the APK
```

## 1. Get the APK
1. Push this folder to a GitHub repo (branch `main`). The **Build Android APK** workflow runs and publishes `Voxa.apk` under **Releases → latest**.
2. Optional: set a repository variable `SERVER_URL` (Settings → Variables) so the APK opens your server directly. Otherwise the app asks for the address once.
3. Open the release on your phone, download `Voxa.apk`, allow "install unknown apps", install.

## 2. Run the server (the app talks to it)
Deploy `web/` with `render.yaml` (Render → New → Blueprint), or run anywhere with Node 22 + Postgres:
```
cd web && cp .env.example .env && npm install && npm run start:prod
```
Create an API key on the **API & Docs** page. With `REQUIRE_API_KEY=true` the `/v1` endpoints need it.

## 3. Use it from ULTRON (ElevenLabs-compatible)
```
POST  https://YOUR-SERVER/v1/text-to-speech/ultron-prime      header: xi-api-key: YOUR_KEY
body  {"text": "Good morning, Boss."}                          -> audio/mpeg
GET   https://YOUR-SERVER/v1/voices
```
Point any ElevenLabs client at your server's base URL and use a Voxa voice ID.

Voice IDs: `ultron-prime`, `ultron-menace`, `ultron-hindi`, `ultron-hinglish`, `jarvis-uk`, `friday-ai`, `boss-assistant-hindi`
Urdu female: `ur-uzma`, `ur-gul`, `ur-uzma-soft`, `ur-uzma-news`, `ur-gul-bright`, `ur-gul-deep`
Urdu male: `ur-asad-deep`, `ur-asad-young`, `ur-asad-news`, `ur-salman-narrator`, `ur-salman-bright`, `ur-salman-deep` (plus base `ur-PK-AsadNeural`, `ur-IN-SalmanNeural`)

## 4. AI Dubbing worker
Needs a machine with a GPU for long videos (Docker: `docker build -t voxa-worker worker && docker run --gpus all -p 8000:8000 -e WORKER_TOKEN=secret -e HF_TOKEN=hf_xxx -v voxa-data:/data voxa-worker`).
Set `DUBBING_WORKER_URL` and `DUBBING_WORKER_TOKEN` on the web server to match.

What it does for each job: downloads the link (up to 4K) → separates speech from music/effects (Demucs) → detects the spoken language (Whisper) → detects each speaker (pyannote, needs `HF_TOKEN` and accepting the model terms on Hugging Face) → translates → gives every speaker a different voice → fits lines to the original timing with no dub-on-dub overlap → ducks the music under the voice → muxes onto the original video stream (resolution is never changed).

Limits you should know: quality of free voices is good but not identical to ElevenLabs; a video's speaker count beyond the free engine's voices is covered by pitch/pace-shaped variants; downloads from cloud servers are often blocked by YouTube (set `YT_COOKIES`); a 3–4 hour 4K file is tens of GB and needs a worker with disk and bandwidth; only dub content you own or have permission to translate.

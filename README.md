# DanceMirror 💃

A mobile app for learning dance moves from YouTube Shorts — with mirror mode, slow motion, and a personal library.

---

## How it works

1. User pastes a YouTube Shorts URL
2. Your **backend server** downloads the video using `yt-dlp` and serves it as an MP4
3. The **React Native app** plays the video natively — enabling real mirror + speed control
4. User saves dances to "To Learn" or "Learned" folders

---

## Backend Setup (Python)

```bash
cd backend
pip install -r requirements.txt
python server.py
# Runs on http://0.0.0.0:5000
```

**For production**, deploy to any VPS (Railway, Render, DigitalOcean, etc.) and point `API_BASE` in the app to your public URL.

### Endpoints
| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/info` | Get video title + thumbnail |
| POST | `/api/download` | Download video, get stream token |
| GET | `/api/video/<token>` | Stream the MP4 |
| GET | `/api/health` | Health check |

Downloads auto-delete after 1 hour to save disk space.

---

## Frontend Setup (React Native / Expo)

```bash
cd frontend
npx create-expo-app DanceMirror --template blank-typescript
# Copy App.tsx into the new project
cd DanceMirror
npx expo install expo-av @react-native-async-storage/async-storage
```

Then edit `App.tsx` line 1:
```ts
const API_BASE = "http://YOUR_SERVER_IP:5000";
```

Run on device:
```bash
npx expo start
# Scan QR code with Expo Go app (iOS or Android)
```

Build for App Store / Play Store:
```bash
npx eas build --platform ios
npx eas build --platform android
```

---

## Features
- ✅ Paste any YouTube Shorts (or regular YouTube) link
- ✅ Real video playback (not embedded — full control)
- ✅ Mirror mode (horizontal flip)
- ✅ Speed: 0.25× / 0.5× / 0.75× / 1×
- ✅ Name your dance
- ✅ Save to "To Learn" folder
- ✅ Archive to "Learned" folder
- ✅ Move dances between folders
- ✅ Tap any saved dance to reload it in the player

---

## Legal note
yt-dlp downloads videos for personal use. Check YouTube's Terms of Service for your specific use case before distributing commercially.

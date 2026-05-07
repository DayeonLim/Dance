/**
 * DanceMirror — App.tsx
 * React Native (Expo) — works on iOS & Android
 *
 * Install deps:
 *   npx create-expo-app DanceMirror --template blank-typescript
 *   cd DanceMirror
 *   npx expo install expo-av expo-file-system @react-native-async-storage/async-storage
 *   npm install
 *
 * Set API_BASE to your backend URL (e.g. http://192.168.1.x:5000 on local network,
 * or your deployed server URL for production).
 */

import React, { useState, useRef, useCallback, useEffect } from "react";
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  SafeAreaView, ScrollView, Image, Alert, ActivityIndicator,
  Animated, Platform, Dimensions,
} from "react-native";
import { Video, ResizeMode, AVPlaybackStatus } from "expo-av";
import AsyncStorage from "@react-native-async-storage/async-storage";

// ─── CONFIG ──────────────────────────────────────────────────────────────────
const API_BASE = "http://YOUR_SERVER_IP:5000"; // ← change this

// ─── TYPES ───────────────────────────────────────────────────────────────────
interface DanceEntry {
  id: string;
  name: string;
  url: string;           // original YouTube URL
  videoUrl: string;      // /api/video/<token> path
  thumbnail: string;
  savedAt: number;
}

type Folder = "tolearn" | "learned";

const SPEEDS = [0.25, 0.5, 0.75, 1.0] as const;
type Speed = typeof SPEEDS[number];

// ─── COLORS ──────────────────────────────────────────────────────────────────
const C = {
  bg:       "#0d0d0f",
  surface:  "#18181c",
  surface2: "#222228",
  border:   "rgba(255,255,255,0.08)",
  muted:    "rgba(240,238,232,0.45)",
  text:     "#f0eee8",
  pink:     "#f072a0",
  purple:   "#a78bfa",
  teal:     "#34d399",
  red:      "#f87171",
};

// ─── MAIN APP ─────────────────────────────────────────────────────────────────
export default function App() {
  const [tab, setTab]           = useState<"player" | "library">("player");
  const [url, setUrl]           = useState("");
  const [loading, setLoading]   = useState(false);  // downloading from backend
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [thumbnail, setThumbnail] = useState<string | null>(null);
  const [videoTitle, setVideoTitle] = useState("");
  const [isMirrored, setIsMirrored] = useState(false);
  const [speed, setSpeed]       = useState<Speed>(1.0);
  const [danceName, setDanceName] = useState("");
  const [status, setStatus]     = useState<AVPlaybackStatus | null>(null);

  const [toLearn, setToLearn]   = useState<DanceEntry[]>([]);
  const [learned, setLearned]   = useState<DanceEntry[]>([]);

  const videoRef = useRef<Video>(null);
  const toast    = useRef(new Animated.Value(0)).current;
  const [toastMsg, setToastMsg] = useState("");

  // load saved dances on mount
  useEffect(() => {
    AsyncStorage.multiGet(["dm_tolearn", "dm_learned"]).then(pairs => {
      for (const [key, val] of pairs) {
        if (!val) continue;
        try {
          const parsed = JSON.parse(val);
          if (key === "dm_tolearn") setToLearn(parsed);
          else setLearned(parsed);
        } catch {}
      }
    });
  }, []);

  const saveLists = (tl: DanceEntry[], lrn: DanceEntry[]) => {
    AsyncStorage.multiSet([
      ["dm_tolearn", JSON.stringify(tl)],
      ["dm_learned",  JSON.stringify(lrn)],
    ]);
  };

  // ── toast ──────────────────────────────────────────────────────────────────
  const showToast = (msg: string) => {
    setToastMsg(msg);
    Animated.sequence([
      Animated.timing(toast, { toValue: 1, duration: 250, useNativeDriver: true }),
      Animated.delay(1800),
      Animated.timing(toast, { toValue: 0, duration: 250, useNativeDriver: true }),
    ]).start();
  };

  // ── load video from backend ────────────────────────────────────────────────
  const handleLoad = async () => {
    if (!url.trim()) return;
    setLoading(true);
    setVideoUrl(null);

    try {
      // 1. fetch info (title + thumbnail)
      const infoRes = await fetch(`${API_BASE}/api/info`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const info = await infoRes.json();
      if (info.error) throw new Error(info.error);
      setVideoTitle(info.title);
      setThumbnail(info.thumbnail);

      // 2. download the video
      const dlRes = await fetch(`${API_BASE}/api/download`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const dl = await dlRes.json();
      if (dl.error) throw new Error(dl.error);

      setVideoUrl(`${API_BASE}${dl.videoUrl}`);
      setIsMirrored(false);
      setSpeed(1.0);
      showToast("✅ Video loaded!");
    } catch (e: any) {
      Alert.alert("Couldn't load video", e.message || "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  // ── speed ──────────────────────────────────────────────────────────────────
  const handleSpeed = async (s: Speed) => {
    setSpeed(s);
    await videoRef.current?.setRateAsync(s, true);
  };

  // ── save helpers ───────────────────────────────────────────────────────────
  const makeEntry = (): DanceEntry => ({
    id:       Date.now().toString(),
    name:     danceName.trim() || "Untitled Dance",
    url,
    videoUrl: videoUrl!,
    thumbnail: thumbnail || "",
    savedAt:  Date.now(),
  });

  const addToLearn = () => {
    if (!videoUrl) { showToast("Load a video first!"); return; }
    const entry = makeEntry();
    const next = [entry, ...toLearn];
    setToLearn(next);
    saveLists(next, learned);
    showToast("📌 Added to To Learn!");
    setDanceName("");
  };

  const markLearned = () => {
    if (!videoUrl) { showToast("Load a video first!"); return; }
    const entry = makeEntry();
    const next = [entry, ...learned];
    setLearned(next);
    saveLists(toLearn, next);
    showToast("🎉 Saved to Learned!");
    setDanceName("");
  };

  // ── library operations ─────────────────────────────────────────────────────
  const openEntry = (entry: DanceEntry) => {
    setUrl(entry.url);
    setVideoUrl(entry.videoUrl);
    setThumbnail(entry.thumbnail);
    setVideoTitle(entry.name);
    setIsMirrored(false);
    setSpeed(1.0);
    setTab("player");
  };

  const deleteEntry = (folder: Folder, id: string) => {
    if (folder === "tolearn") {
      const next = toLearn.filter(d => d.id !== id);
      setToLearn(next); saveLists(next, learned);
    } else {
      const next = learned.filter(d => d.id !== id);
      setLearned(next); saveLists(toLearn, next);
    }
    showToast("🗑 Removed");
  };

  const moveEntry = (fromFolder: Folder, id: string) => {
    if (fromFolder === "tolearn") {
      const entry = toLearn.find(d => d.id === id);
      if (!entry) return;
      const tl = toLearn.filter(d => d.id !== id);
      const lrn = [entry, ...learned];
      setToLearn(tl); setLearned(lrn); saveLists(tl, lrn);
      showToast("🎉 Marked as Learned!");
    } else {
      const entry = learned.find(d => d.id === id);
      if (!entry) return;
      const lrn = learned.filter(d => d.id !== id);
      const tl = [entry, ...toLearn];
      setLearned(lrn); setToLearn(tl); saveLists(tl, lrn);
      showToast("📌 Moved to To Learn");
    }
  };

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={s.safe}>
      {/* NAV */}
      <View style={s.nav}>
        <Text style={s.logo}>✦ DanceMirror</Text>
        <View style={s.navTabs}>
          {(["player", "library"] as const).map(t => (
            <TouchableOpacity key={t} style={[s.navTab, tab === t && s.navTabActive]} onPress={() => setTab(t)}>
              <Text style={[s.navTabText, tab === t && s.navTabTextActive]}>
                {t === "player" ? "▶ Player" : "📁 Library"}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* PLAYER TAB */}
      {tab === "player" && (
        <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled">
          {/* URL bar */}
          <View style={s.urlBar}>
            <TextInput
              style={s.urlInput}
              placeholder="Paste YouTube Shorts link…"
              placeholderTextColor={C.muted}
              value={url}
              onChangeText={setUrl}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <TouchableOpacity style={s.loadBtn} onPress={handleLoad} disabled={loading}>
              {loading
                ? <ActivityIndicator color="#fff" size="small" />
                : <Text style={s.loadBtnText}>Load</Text>}
            </TouchableOpacity>
          </View>

          {loading && (
            <View style={s.loadingBanner}>
              <ActivityIndicator color={C.pink} />
              <Text style={s.loadingText}>Downloading video… this takes ~5–15 seconds</Text>
            </View>
          )}

          {/* Video player */}
          {videoUrl ? (
            <View style={[s.videoWrap, isMirrored && s.mirrored]}>
              <Video
                ref={videoRef}
                source={{ uri: videoUrl }}
                style={s.video}
                resizeMode={ResizeMode.CONTAIN}
                useNativeControls
                isLooping
                onPlaybackStatusUpdate={setStatus}
                rate={speed}
              />
            </View>
          ) : !loading && (
            <View style={s.placeholder}>
              <Text style={{ fontSize: 40, opacity: 0.3 }}>💃</Text>
              <Text style={s.placeholderText}>Paste a YouTube Shorts link to start</Text>
            </View>
          )}

          {/* Controls */}
          {videoUrl && (
            <View style={s.controlsCard}>
              {/* Mirror */}
              <View style={s.ctrlRow}>
                <Text style={s.ctrlLabel}>MIRROR</Text>
                <TouchableOpacity
                  style={[s.mirrorBtn, isMirrored && s.mirrorBtnOn]}
                  onPress={() => setIsMirrored(m => !m)}
                >
                  <View style={[s.mirrorDot, isMirrored && s.mirrorDotOn]} />
                  <Text style={[s.mirrorBtnText, isMirrored && { color: C.pink }]}>
                    {isMirrored ? "Mirror ON" : "Mirror off"}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Speed */}
              <View style={s.ctrlRow}>
                <Text style={s.ctrlLabel}>SPEED</Text>
                <View style={s.speedBtns}>
                  {SPEEDS.map(sp => (
                    <TouchableOpacity
                      key={sp}
                      style={[s.speedBtn, speed === sp && s.speedBtnActive]}
                      onPress={() => handleSpeed(sp)}
                    >
                      <Text style={[s.speedBtnText, speed === sp && { color: C.purple }]}>
                        {sp}×
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </View>
          )}

          {/* Save row */}
          {videoUrl && (
            <View style={s.saveSection}>
              <TextInput
                style={s.danceNameInput}
                placeholder="Name this dance…"
                placeholderTextColor={C.muted}
                value={danceName}
                onChangeText={setDanceName}
              />
              <View style={s.saveButtons}>
                <TouchableOpacity style={s.toLearnBtn} onPress={addToLearn}>
                  <Text style={s.toLearnBtnText}>+ To Learn</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.learnedBtn} onPress={markLearned}>
                  <Text style={s.learnedBtnText}>✓ Learned</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </ScrollView>
      )}

      {/* LIBRARY TAB */}
      {tab === "library" && (
        <ScrollView style={{ flex: 1, padding: 16 }}>
          <FolderSection
            title="To Learn" icon="📌" color={C.purple}
            entries={toLearn} folder="tolearn"
            onOpen={openEntry} onDelete={deleteEntry} onMove={moveEntry}
          />
          <FolderSection
            title="Learned" icon="🏆" color={C.teal}
            entries={learned} folder="learned"
            onOpen={openEntry} onDelete={deleteEntry} onMove={moveEntry}
          />
        </ScrollView>
      )}

      {/* Toast */}
      <Animated.View style={[s.toast, { opacity: toast, transform: [{ translateY: toast.interpolate({ inputRange: [0,1], outputRange: [20,0] }) }] }]}>
        <Text style={s.toastText}>{toastMsg}</Text>
      </Animated.View>
    </SafeAreaView>
  );
}

// ─── FOLDER SECTION COMPONENT ─────────────────────────────────────────────────
function FolderSection({ title, icon, color, entries, folder, onOpen, onDelete, onMove }: {
  title: string; icon: string; color: string;
  entries: DanceEntry[]; folder: Folder;
  onOpen: (e: DanceEntry) => void;
  onDelete: (f: Folder, id: string) => void;
  onMove: (f: Folder, id: string) => void;
}) {
  return (
    <View style={{ marginBottom: 28 }}>
      <View style={s.folderHeader}>
        <View style={[s.folderIcon, { backgroundColor: color + "22" }]}>
          <Text style={{ fontSize: 16 }}>{icon}</Text>
        </View>
        <Text style={s.folderTitle}>{title}</Text>
        <View style={s.folderCount}>
          <Text style={s.folderCountText}>{entries.length}</Text>
        </View>
      </View>
      {entries.length === 0 && (
        <View style={s.emptyState}>
          <Text style={s.emptyText}>Nothing here yet</Text>
        </View>
      )}
      {entries.map(entry => (
        <TouchableOpacity key={entry.id} style={s.danceCard} onPress={() => onOpen(entry)}>
          {entry.thumbnail ? (
            <Image source={{ uri: entry.thumbnail }} style={s.danceThumb} />
          ) : (
            <View style={[s.danceThumb, { justifyContent: "center", alignItems: "center" }]}>
              <Text style={{ fontSize: 20 }}>💃</Text>
            </View>
          )}
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={s.danceName} numberOfLines={1}>{entry.name}</Text>
            <Text style={s.danceUrl} numberOfLines={1}>{entry.url}</Text>
          </View>
          <View style={{ flexDirection: "row", gap: 6 }}>
            <TouchableOpacity style={s.iconBtn} onPress={() => onMove(folder, entry.id)}>
              <Text style={{ color: C.purple, fontSize: 13 }}>{folder === "tolearn" ? "✓" : "↩"}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.iconBtn} onPress={() => onDelete(folder, entry.id)}>
              <Text style={{ color: C.red, fontSize: 13 }}>✕</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      ))}
    </View>
  );
}

// ─── STYLES ───────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  safe:        { flex: 1, backgroundColor: C.bg },
  nav:         { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 0.5, borderBottomColor: C.border },
  logo:        { fontSize: 18, fontWeight: "700", color: C.pink },
  navTabs:     { flexDirection: "row", backgroundColor: C.surface, borderRadius: 20, padding: 3 },
  navTab:      { paddingVertical: 5, paddingHorizontal: 12, borderRadius: 16 },
  navTabActive:{ backgroundColor: C.surface2 },
  navTabText:  { fontSize: 12, fontWeight: "500", color: C.muted },
  navTabTextActive: { color: C.text },

  urlBar:      { flexDirection: "row", gap: 8, padding: 14, borderBottomWidth: 0.5, borderBottomColor: C.border },
  urlInput:    { flex: 1, backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.border, borderRadius: 10, color: C.text, paddingHorizontal: 14, paddingVertical: 10, fontSize: 13 },
  loadBtn:     { backgroundColor: C.pink, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 10, justifyContent: "center" },
  loadBtnText: { color: "#fff", fontSize: 13, fontWeight: "600" },

  loadingBanner: { flexDirection: "row", alignItems: "center", gap: 10, margin: 16, backgroundColor: C.surface, borderRadius: 10, padding: 14 },
  loadingText: { fontSize: 13, color: C.muted, flex: 1 },

  placeholder: { margin: 16, backgroundColor: C.surface, borderRadius: 12, borderWidth: 0.5, borderColor: C.border, aspectRatio: 9/16, alignItems: "center", justifyContent: "center", gap: 10 },
  placeholderText: { fontSize: 13, color: C.muted },

  videoWrap:   { margin: 16, borderRadius: 12, overflow: "hidden", backgroundColor: "#000", aspectRatio: 9/16 },
  mirrored:    { transform: [{ scaleX: -1 }] },
  video:       { width: "100%", height: "100%" },

  controlsCard: { marginHorizontal: 16, backgroundColor: C.surface, borderRadius: 12, borderWidth: 0.5, borderColor: C.border, padding: 14, gap: 14 },
  ctrlRow:     { flexDirection: "row", alignItems: "center", gap: 10 },
  ctrlLabel:   { fontSize: 10, fontWeight: "700", color: C.muted, letterSpacing: 0.8, width: 52 },

  mirrorBtn:   { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: C.surface2, borderWidth: 0.5, borderColor: C.border, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  mirrorBtnOn: { backgroundColor: "rgba(240,114,160,0.15)", borderColor: C.pink },
  mirrorBtnText: { fontSize: 13, fontWeight: "500", color: C.text },
  mirrorDot:   { width: 8, height: 8, borderRadius: 4, backgroundColor: C.muted },
  mirrorDotOn: { backgroundColor: C.pink },

  speedBtns:   { flex: 1, flexDirection: "row", gap: 6 },
  speedBtn:    { flex: 1, backgroundColor: C.surface2, borderWidth: 0.5, borderColor: C.border, borderRadius: 8, paddingVertical: 7, alignItems: "center" },
  speedBtnActive: { backgroundColor: "rgba(167,139,250,0.15)", borderColor: C.purple },
  speedBtnText:{ fontSize: 12, fontWeight: "600", color: C.muted },

  saveSection: { margin: 16, gap: 10 },
  danceNameInput: { backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.border, borderRadius: 10, color: C.text, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13 },
  saveButtons: { flexDirection: "row", gap: 8 },
  toLearnBtn:  { flex: 1, backgroundColor: "rgba(167,139,250,0.15)", borderWidth: 0.5, borderColor: C.purple, borderRadius: 10, paddingVertical: 10, alignItems: "center" },
  toLearnBtnText: { color: C.purple, fontSize: 13, fontWeight: "600" },
  learnedBtn:  { flex: 1, backgroundColor: "rgba(52,211,153,0.15)", borderWidth: 0.5, borderColor: C.teal, borderRadius: 10, paddingVertical: 10, alignItems: "center" },
  learnedBtnText: { color: C.teal, fontSize: 13, fontWeight: "600" },

  folderHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 },
  folderIcon:  { width: 32, height: 32, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  folderTitle: { fontSize: 15, fontWeight: "600", color: C.text },
  folderCount: { marginLeft: "auto", backgroundColor: C.surface, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 10 },
  folderCountText: { fontSize: 12, color: C.muted },

  danceCard:   { backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.border, borderRadius: 12, padding: 12, marginBottom: 8, flexDirection: "row", alignItems: "center" },
  danceThumb:  { width: 52, height: 36, borderRadius: 6, backgroundColor: C.surface2 },
  danceName:   { fontSize: 14, fontWeight: "500", color: C.text },
  danceUrl:    { fontSize: 11, color: C.muted, marginTop: 2 },
  iconBtn:     { width: 28, height: 28, backgroundColor: C.surface2, borderWidth: 0.5, borderColor: C.border, borderRadius: 7, alignItems: "center", justifyContent: "center" },

  emptyState:  { paddingVertical: 20, alignItems: "center" },
  emptyText:   { fontSize: 13, color: C.muted },

  toast:       { position: "absolute", bottom: 32, alignSelf: "center", backgroundColor: C.surface2, borderWidth: 0.5, borderColor: C.border, borderRadius: 10, paddingHorizontal: 18, paddingVertical: 10 },
  toastText:   { fontSize: 13, fontWeight: "500", color: C.text },
});

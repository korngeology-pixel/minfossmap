// script.js (type="module")
// GitHub Pages 用に相対パスを調整したバージョン
// firebase と Firestore はブラウザ用モジュールCDNを使用

import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js";
import {
  getFirestore,
  collection,
  addDoc,
  deleteDoc,
  doc,
  updateDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";

// Firebase 設定（既にお知らせの値をそのまま使用）
const firebaseConfig = {
  apiKey: "AIzaSyBf-QtcQW5L34YNV3wQX65dKqBxGRIF2V4",
  authDomain: "minfoss-map.firebaseapp.com",
  projectId: "minfoss-map",
  storageBucket: "minfoss-map.firebasestorage.app",
  messagingSenderId: "153831795879",
  appId: "1:153831795879:web:2a45afacee0f9f34733f82",
  measurementId: "G-7YSSNLNWVV"
};

// 初期化
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// アイコン（images フォルダ内のファイル名はそのまま使う想定）
const icons = {
  "鉱物": L.icon({
    iconUrl: './images/marker-icon-red.png',
    iconRetinaUrl: './images/marker-icon-2x.png',
    shadowUrl: './images/marker-shadow.png',
    iconSize: [25,41],
    iconAnchor: [12,41],
    popupAnchor: [0,-41]
  }),
  "化石": L.icon({
    iconUrl: './images/marker-icon-blue.png',
    iconRetinaUrl: './images/marker-icon-2x.png',
    shadowUrl: './images/marker-shadow.png',
    iconSize: [25,41],
    iconAnchor: [12,41],
    popupAnchor: [0,-41]
  }),
  "両方": L.icon({
    iconUrl: './images/marker-icon-violet.png',
    iconRetinaUrl: './images/marker-icon-2x.png',
    shadowUrl: './images/marker-shadow.png',
    iconSize: [25,41],
    iconAnchor: [12,41],
    popupAnchor: [0,-41]
  }),
  "default": L.icon({
    iconUrl: './images/marker-icon-blue.png',
    iconRetinaUrl: './images/marker-icon-2x.png',
    shadowUrl: './images/marker-shadow.png',
    iconSize: [25,41],
    iconAnchor: [12,41],
    popupAnchor: [0,-41]
  })
};

// 日本限定の bounds
const japanBounds = L.latLngBounds(
  L.latLng(20.0, 122.0),
  L.latLng(46.0, 154.0)
);

// 地図初期化（日本全体が見える初期表示）
const map = L.map('map', {
  center: [36.0, 138.0],
  zoom: 5,
  minZoom: 5,
  maxZoom: 13,
  maxBounds: japanBounds,
  maxBoundsViscosity: 1.0,
  worldCopyJump: false,
  noWrap: true
});

// タイル（OSM Japan：日本語地図）
L.tileLayer("https://tile.openstreetmap.jp/{z}/{x}/{y}.png", {
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/">OpenStreetMap</a> contributors | 日本語地図：<a href="https://tile.openstreetmap.jp/">OSM Japan</a>',
  maxZoom: 18,
  minZoom: 5,
  noWrap: true,
  bounds: japanBounds
}).addTo(map);

// マーカー重複を避ける Map
const markerMap = new Map();

// Firestore コレクション準備
const pinsCol = collection(db, "pins");
const pinsQuery = query(pinsCol, orderBy("createdAt", "desc"));

// Firestore のリアルタイム監視
onSnapshot(pinsQuery, (snapshot) => {
  snapshot.docChanges().forEach((change) => {
    const docSnap = change.doc;
    const id = docSnap.id;
    const data = docSnap.data();

    if (change.type === "added") {
      if (markerMap.has(id)) return;
      if (!data || typeof data.lat !== "number" || typeof data.lng !== "number") return;

      const title = data.title || "（名称なし）";
      const desc = data.desc || "";
      const type = data.type || "化石";
      const collectible = !!data.collectible;

      const icon = icons[type] || icons["default"];

      const popupHtml = `<div style="min-width:180px;">
        <strong>${escapeHtml(title)}</strong><br>
        ${escapeHtml(desc)}<br>
        種類: ${escapeHtml(type)}<br>
        採集: ${collectible ? "可能" : "不可"}
      </div>`;

      const m = L.marker([data.lat, data.lng], { icon }).addTo(map);
      m.bindPopup(popupHtml);
      markerMap.set(id, m);

      // 右クリック(コンテキストメニュー)で削除 / 編集（簡易）
      m.on("contextmenu", async () => {
        const action = prompt("操作を入力してください：delete / edit / cancel", "cancel");
        if (!action) return;
        if (action.toLowerCase() === "delete") {
          if (!confirm(`ピン「${title}」を削除しますか？（元に戻せません）`)) return;
          try {
            map.removeLayer(m);
            markerMap.delete(id);
            await deleteDoc(doc(db, "pins", id));
            console.log("削除しました:", id);
          } catch (err) {
            console.error("削除エラー:", err);
            alert("削除に失敗しました。コンソールを確認してください。");
          }
        } else if (action.toLowerCase() === "edit") {
          try {
            const newTitle = prompt("新しいタイトルを入力してください", title);
            if (newTitle === null) return;
            const newDesc = prompt("新しい説明を入力してください", desc) || "";
            const newType = prompt("種別を入力（鉱物 / 化石 / 両方）", type) || type;
            const newCollectible = confirm("採集可能ですか？ OK=はい");

            const updateData = {
              title: newTitle,
              desc: newDesc,
              type: newType,
              collectible: newCollectible
            };
            await updateDoc(doc(db, "pins", id), updateData);
            // onSnapshot が反映してくれる
          } catch (err) {
            console.error("編集エラー:", err);
            alert("編集に失敗しました。");
          }
        }
      });
    }

    if (change.type === "removed") {
      if (markerMap.has(id)) {
        const m = markerMap.get(id);
        map.removeLayer(m);
        markerMap.delete(id);
      }
    }

    if (change.type === "modified") {
      // 単純化のため、削除して再追加（確実で簡潔）
      if (markerMap.has(id)) {
        const m = markerMap.get(id);
        map.removeLayer(m);
        markerMap.delete(id);
      }
      const data2 = change.doc.data();
      if (data2 && typeof data2.lat === "number" && typeof data2.lng === "number") {
        const icon2 = icons[data2.type] || icons["default"];
        const m2 = L.marker([data2.lat, data2.lng], { icon: icon2 }).addTo(map);
        const popupHtml2 = `<div style="min-width:180px;"><strong>${escapeHtml(data2.title || "（名称なし）")}</strong><br>${escapeHtml(data2.desc || "")}<br>種類: ${escapeHtml(data2.type || "")}</div>`;
        m2.bindPopup(popupHtml2);
        markerMap.set(id, m2);
      }
    }
  });
}, (err) => {
  console.error("onSnapshot error:", err);
  alert("Firestore の読み取りでエラーが発生しました。コンソールを確認してください。");
});

// 地図クリックでピン追加（日本国内に限定）
map.on("click", async (e) => {
  const lat = e.latlng.lat;
  const lng = e.latlng.lng;

  // 日本領域チェック
  if (!isInJapan(lat, lng)) {
    alert("日本国内にのみピンを追加できます。");
    return;
  }

  const title = prompt("鉱物/化石の名前を入力してください（例：水晶）", "");
  if (title === null || title.trim() === "") return;
  const desc = prompt("説明・採集情報（任意）を入力してください", "") || "";
  const typeInput = prompt("種別を入力してください（鉱物 / 化石 / 両方）", "鉱物");
  const type = (typeInput && (typeInput === "鉱物" || typeInput === "化石" || typeInput === "両方")) ? typeInput : "鉱物";
  const collectible = confirm("採集可能ですか？ OK=はい");

  try {
    await addDoc(pinsCol, {
      lat,
      lng,
      title,
      desc,
      type,
      collectible,
      createdAt: serverTimestamp()
    });
  } catch (err) {
    console.error("保存エラー:", err);
    alert("ピンの保存に失敗しました。");
  }
});

// ヘルパー
function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function isInJapan(lat, lng) {
  return lat >= 20 && lat <= 46 && lng >= 122 && lng <= 154;
}

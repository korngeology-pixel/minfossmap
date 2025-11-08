// module script

import { initializeApp } from "https://www.gstatic.com/firebasejs/12.5.0/firebase-app.js";
import {
  getFirestore, collection, addDoc, doc, updateDoc, deleteDoc,
  onSnapshot, query, orderBy, serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.5.0/firebase-firestore.js";

// Firebase config - replace with your project values if needed
const firebaseConfig = {
  apiKey: "AIzaSyBf-QtcQW5L34YNV3wQX65dKqBxGRIF2V4",
  authDomain: "minfoss-map.firebaseapp.com",
  projectId: "minfoss-map",
  storageBucket: "minfoss-map.firebasestorage.app",
  messagingSenderId: "153831795879",
  appId: "1:153831795879:web:2a45afacee0f9f34733f82",
  measurementId: "G-7YSSNLNWVV"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// DOM
const sidebar = document.getElementById('sidebar');
const sidebarToggle = document.getElementById('sidebarToggle');
const closeSidebar = document.getElementById('closeSidebar');
const markerListEl = document.getElementById('markerList');
const addPinBtn = document.getElementById('addPinBtn');
const locBtn = document.getElementById('locBtn');
const modeAll = document.getElementById('modeAll');
const modeMineral = document.getElementById('modeMineral');
const modeFossil = document.getElementById('modeFossil');

const modalWrap = document.getElementById('modalWrap');
const pinForm = document.getElementById('pinForm');
const modalTitle = document.getElementById('modalTitle');
const inputTitle = document.getElementById('inputTitle');
const inputNotes = document.getElementById('inputNotes');
const itemsContainer = document.getElementById('itemsContainer');
const addItemBtn = document.getElementById('addItemBtn');
const saveBtn = document.getElementById('saveBtn');
const cancelBtn = document.getElementById('cancelBtn');
const deleteBtn = document.getElementById('deleteBtn');

let currentMode = "all"; // all | 鉱物 | 化石
let currentEdit = null; // { id, docData }
let tempLatLng = null;

// Marker icons
const ICON_PATH = 'images';
const iconRed = L.icon({ iconUrl: `${ICON_PATH}/marker-icon-red.png`, iconSize: [25,41], iconAnchor:[12,41], popupAnchor:[0,-41], shadowUrl:`${ICON_PATH}/marker-shadow.png`});
const iconBlue = L.icon({ iconUrl: `${ICON_PATH}/marker-icon-blue.png`, iconSize: [25,41], iconAnchor:[12,41], popupAnchor:[0,-41], shadowUrl:`${ICON_PATH}/marker-shadow.png`});
const iconVio = L.icon({ iconUrl: `${ICON_PATH}/marker-icon-violet.png`, iconSize: [25,41], iconAnchor:[12,41], popupAnchor:[0,-41], shadowUrl:`${ICON_PATH}/marker-shadow.png`});

// Japan bounds
const japanBounds = L.latLngBounds([20.0,122.0],[46.0,154.0]);

// init map
const map = L.map('map', {
  center: [36.0,138.0],
  zoom: 5,
  minZoom: 5,
  maxZoom: 13,
  maxBounds: japanBounds,
  maxBoundsViscosity: 1.0,
  worldCopyJump: false,
  attributionControl: false
});
L.tileLayer("https://tile.openstreetmap.jp/{z}/{x}/{y}.png", {
  maxZoom: 18,
  minZoom: 5,
  bounds: japanBounds,
  attribution: '&copy; OpenStreetMap contributors'
}).addTo(map);

// Firestore
const pinsCol = collection(db, "pins");
const pinsQuery = query(pinsCol, orderBy("createdAt","desc"));
const markerMap = new Map(); // id -> { marker, data }

// helpers
function showSidebar(open){
  if(open){
    sidebar.classList.remove('closed');
    sidebar.setAttribute('aria-hidden','false');
  } else {
    sidebar.classList.add('closed');
    sidebar.setAttribute('aria-hidden','true');
  }
}

function openModalForNew(latlng){
  currentEdit = null;
  tempLatLng = latlng;
  modalTitle.textContent = "新規ピン作成";
  inputTitle.value = "";
  inputNotes.value = "";
  itemsContainer.innerHTML = "";
  addItemRow();
  deleteBtn.classList.add('hidden');
  modalWrap.classList.remove('hidden');
  modalWrap.setAttribute('aria-hidden','false');
}

function openModalForEdit(id, data){
  currentEdit = id;
  tempLatLng = { lat: data.lat, lng: data.lng };
  modalTitle.textContent = "ピン編集";
  inputTitle.value = data.title || "";
  inputNotes.value = data.notes || "";
  itemsContainer.innerHTML = "";
  const arr = Array.isArray(data.items) ? data.items : [];
  if(arr.length === 0) addItemRow();
  arr.forEach(it => addItemRow(it));
  deleteBtn.classList.remove('hidden');
  modalWrap.classList.remove('hidden');
  modalWrap.setAttribute('aria-hidden','false');
}

function closeModal(){
  modalWrap.classList.add('hidden');
  modalWrap.setAttribute('aria-hidden','true');
  currentEdit = null;
  tempLatLng = null;
}

function addItemRow(item){
  const row = document.createElement('div');
  row.className = 'item-row';
  const name = document.createElement('input');
  name.type = 'text';
  name.placeholder = '種類名（例：水晶）';
  name.value = item ? (item.name || "") : "";
  const select = document.createElement('select');
  select.className = 'small-type';
  const opt1 = new Option('鉱物','鉱物');
  const opt2 = new Option('化石','化石');
  select.add(opt1); select.add(opt2);
  if(item && item.type) select.value = item.type;
  const note = document.createElement('input');
  note.type = 'text';
  note.placeholder = '備考（任意）';
  note.value = item ? (item.note || "") : "";
  const removeBtn = document.createElement('button');
  removeBtn.type = 'button';
  removeBtn.textContent = '削除';
  removeBtn.onclick = () => row.remove();
  row.appendChild(name);
  row.appendChild(select);
  row.appendChild(note);
  row.appendChild(removeBtn);
  itemsContainer.appendChild(row);
}

// compute marker icon from items
function chooseIconByItems(items){
  let hasMineral=false, hasFossil=false;
  (items||[]).forEach(it=>{
    if(it.type === '鉱物') hasMineral = true;
    if(it.type === '化石') hasFossil = true;
  });
  if(hasMineral && hasFossil) return iconVio;
  if(hasMineral) return iconRed;
  return iconBlue;
}

function buildPopupHtml(data){
  const title = data.title || '（名称なし）';
  const notes = data.notes || '';
  const fav = data.favorite ? '⭐' : '';
  let html = `<div style="min-width:180px"><strong>${escapeHtml(title)} ${fav}</strong><div style="font-size:12px;color:#444">${escapeHtml(notes)}</div><hr style="margin:6px 0"/>`;
  const items = data.items || [];
  html += `<div style="font-size:13px">`;
  items.forEach(it=>{
    html += `<div>・${escapeHtml(it.name||'')} <small style="color:#666">[${escapeHtml(it.type||'')}] ${escapeHtml(it.note||'')}</small></div>`;
  });
  html += `</div><hr style="margin:6px 0"/>`;
  html += `<div style="text-align:right"><button data-action="edit" data-id="${data._id||''}">編集</button> <button data-action="fav" data-id="${data._id||''}">${data.favorite ? '★' : '☆'}</button></div>`;
  html += `</div>`;
  return html;
}

function escapeHtml(s){ if(!s) return ''; return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#039;'); }

// Firestore realtime
onSnapshot(pinsQuery, (snapshot) => {
  snapshot.docChanges().forEach(async (change) => {
    const id = change.doc.id;
    const data = change.doc.data();
    data._id = id;
    if(change.type === 'added' || change.type === 'modified'){
      // remove old marker if exists
      if(markerMap.has(id)){
        const old = markerMap.get(id);
        if(old.marker) map.removeLayer(old.marker);
        markerMap.delete(id);
      }
      // ensure lat/lng present
      if(typeof data.lat !== 'number' || typeof data.lng !== 'number') return;
      // icon decision
      const icon = chooseIconByItems(data.items || []);
      const m = L.marker([data.lat, data.lng], { icon }).addTo(map);
      const popupHtml = buildPopupHtml(data);
      m.bindPopup(popupHtml, { maxWidth:320 });

      // attach click listener for popup button actions
      m.on('popupopen', (e)=>{
        const container = e.popup.getElement();
        if(!container) return;
        container.querySelectorAll('button[data-action]').forEach(btn=>{
          btn.addEventListener('click', async (ev)=>{
            const act = btn.getAttribute('data-action');
            const did = btn.getAttribute('data-id') || id;
            if(act === 'edit'){
              openModalForEdit(did, data);
            } else if(act === 'fav'){
              try {
                await updateDoc(doc(db,'pins',did), { favorite: !data.favorite });
              } catch(err){ console.error(err); alert('お気に入り切替失敗'); }
            }
          });
        });
      });

      // contextmenu (right-click) = delete prompt
      m.on('contextmenu', async ()=>{
        if(confirm('このピンを削除しますか？（元に戻せません）')){
          try {
            await deleteDoc(doc(db,'pins',id));
          } catch(err){ console.error(err); alert('削除失敗'); }
        }
      });

      markerMap.set(id,{ marker:m, data });
    }

    if(change.type === 'removed'){
      if(markerMap.has(id)){
        const obj = markerMap.get(id);
        if(obj.marker) map.removeLayer(obj.marker);
        markerMap.delete(id);
      }
    }
  });

  refreshSidebar();
}, (err)=> {
  console.error('onSnapshot error', err);
  alert('Firestore エラー。コンソールを確認してください。');
});

// sidebar refresh
function refreshSidebar(){
  markerListEl.innerHTML = '';
  // loop sorted by createdAt via markerMap (order maintained by Firestore query)
  const arr = Array.from(markerMap.values());
  arr.forEach(obj=>{
    const d = obj.data;
    // filter by mode
    if(currentMode === '鉱物'){
      const has = (d.items||[]).some(i=>i.type === '鉱物');
      if(!has) return;
    } else if(currentMode === '化石'){
      const has = (d.items||[]).some(i=>i.type === '化石');
      if(!has) return;
    }
    const el = document.createElement('div');
    el.className = 'marker-item';
    const left = document.createElement('div');
    left.innerHTML = `<h4>${escapeHtml(d.title||'（名称なし）')}</h4><small>${escapeHtml(d.notes||'')}</small>`;
    const right = document.createElement('div');
    right.innerHTML = d.favorite ? '⭐' : '';
    el.appendChild(left);
    el.appendChild(right);
    el.addEventListener('click', () => {
      if(obj.marker){
        map.setView(obj.marker.getLatLng(), 10);
        obj.marker.openPopup();
      }
    });
    markerListEl.appendChild(el);
  });
}

// add pin from map click / long-press
map.on('click', (e)=>{
  const latlng = e.latlng;
  if(!japanBounds.contains(latlng)){
    alert('日本領内のみピン追加可能です。');
    return;
  }
  openModalForNew({ lat: latlng.lat, lng: latlng.lng });
});

// mobile long-press support
let touchTimer = null;
map.getContainer().addEventListener('touchstart', (ev)=>{
  if(ev.touches.length !== 1) return;
  const touch = ev.touches[0];
  touchTimer = setTimeout(()=>{
    const containerPoint = map.mouseEventToContainerPoint(touch);
    const latlng = map.containerPointToLatLng(containerPoint);
    if(japanBounds.contains(latlng)) openModalForNew({ lat: latlng.lat, lng: latlng.lng });
    else alert('日本領内のみピン追加可能です。');
  }, 600);
});
map.getContainer().addEventListener('touchend', ()=>{ if(touchTimer) clearTimeout(touchTimer); });
map.getContainer().addEventListener('touchmove', ()=>{ if(touchTimer) clearTimeout(touchTimer); });

// addPinBtn opens center-of-map new pin
addPinBtn.addEventListener('click', ()=>{
  const center = map.getCenter();
  if(!japanBounds.contains(center)){
    map.setView([36.0,138.0],5);
  }
  openModalForNew({ lat: center.lat, lng: center.lng });
});

// loc button
locBtn.addEventListener('click', ()=>{
  if(navigator.geolocation){
    navigator.geolocation.getCurrentPosition((pos)=>{
      map.setView([pos.coords.latitude, pos.coords.longitude], 12);
    }, ()=>{ alert('現在地取得に失敗しました'); });
  } else alert('Geolocation 未対応のブラウザです');
});

// sidebar toggle
sidebarToggle.addEventListener('click', ()=> showSidebar(!sidebar.classList.contains('closed')));
closeSidebar.addEventListener('click', ()=> showSidebar(false));

// mode buttons
function setMode(mode){
  currentMode = mode;
  modeAll.classList.toggle('active', mode==='all');
  modeMineral.classList.toggle('active', mode==='鉱物');
  modeFossil.classList.toggle('active', mode==='化石');
  // refresh display
  // We remove all markers and re-add for simplicity (or toggle visibility)
  markerMap.forEach((obj, id)=>{
    const d = obj.data;
    let show = true;
    if(mode === '鉱物') show = (d.items||[]).some(i=>i.type==='鉱物');
    if(mode === '化石') show = (d.items||[]).some(i=>i.type==='化石');
    if(obj.marker){
      if(show) {
        if(!map.hasLayer(obj.marker)) obj.marker.addTo(map);
      } else {
        if(map.hasLayer(obj.marker)) map.removeLayer(obj.marker);
      }
    }
  });
  refreshSidebar();
}
modeAll.addEventListener('click', ()=> setMode('all'));
modeMineral.addEventListener('click', ()=> setMode('鉱物'));
modeFossil.addEventListener('click', ()=> setMode('化石'));

// modal interactions
addItemBtn.addEventListener('click', ()=> addItemRow());
cancelBtn.addEventListener('click', ()=> closeModal());
deleteBtn.addEventListener('click', async ()=>{
  if(!currentEdit) return;
  if(!confirm('このピンを完全に削除しますか？（元に戻せません）')) return;
  try{
    await deleteDoc(doc(db,'pins',currentEdit));
    closeModal();
  }catch(err){ console.error(err); alert('削除失敗'); }
});

pinForm.addEventListener('submit', async (ev)=>{
  ev.preventDefault();
  const title = inputTitle.value.trim();
  const notes = inputNotes.value.trim();
  const items = [];
  const rows = itemsContainer.querySelectorAll('.item-row');
  rows.forEach(r=>{
    const inputs = r.querySelectorAll('input,select');
    if(inputs.length >= 2){
      const name = inputs[0].value.trim();
      const type = inputs[1].value;
      const note = inputs[2] ? inputs[2].value.trim() : '';
      if(name) items.push({ name, type, note });
    }
  });
  if(!tempLatLng){
    alert('位置情報がありません');
    return;
  }
  const payload = {
    title, notes, items, favorite: false, lat: tempLatLng.lat, lng: tempLatLng.lng, createdAt: serverTimestamp()
  };
  try{
    if(currentEdit){
      await updateDoc(doc(db,'pins',currentEdit), payload);
    } else {
      await addDoc(pinsCol, payload);
    }
    closeModal();
  }catch(err){
    console.error(err);
    alert('保存失敗');
  }
});

// init small: add one blank row at start
if(itemsContainer.children.length === 0) addItemRow();

// accessibility: close modal on backdrop click
modalWrap.addEventListener('click', (e)=>{
  if(e.target === modalWrap) closeModal();
});

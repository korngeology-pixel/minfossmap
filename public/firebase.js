import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js";
import { getFirestore, collection, addDoc, onSnapshot, query, orderBy, serverTimestamp, doc, updateDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";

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

export { app, db, collection, addDoc, onSnapshot, query, orderBy, serverTimestamp, doc, updateDoc, deleteDoc };

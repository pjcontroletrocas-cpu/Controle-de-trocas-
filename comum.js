import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const $ = id => document.getElementById(id);
// O login do colaborador é a matrícula; o Firebase exige o formato de e-mail
export const emailDe = mat => mat.trim().toLowerCase() + '@trocas.example.com';
export const vazio = () => ({ colabs: [], supervisores: [], postos: [], motivos: [] });
export function opcoes(id, lista) {
  const el = $(id), atual = el.value;
  el.replaceChildren(new Option('Selecione...', ''), ...lista.map(([v, t]) => new Option(t, v)));
  el.value = lista.some(([v]) => v === atual) ? atual : '';
}
export const simples = l => l.map(v => [v, v]);

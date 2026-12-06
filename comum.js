import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const $ = id => document.getElementById(id);
// O login do colaborador é a matrícula; o Firebase exige o formato de e-mail
export const emailDe = mat => mat.trim().toLowerCase() + '@trocas.example.com';
export const emailSup = usuario => usuario.trim().toLowerCase() + '@supervisor.example.com';
export const quemAnalisou = t => !t.analisadoPor ? '' :
  t.analisadoPor.endsWith('@supervisor.example.com') ? ' pelo supervisor' : ' pelo administrador';
export const vazio = () => ({ colabs: [], supervisores: [], postos: [], motivos: [] });
export function opcoes(id, lista) {
  const el = $(id), atual = el.value;
  el.replaceChildren(new Option('Selecione...', ''), ...lista.map(([v, t]) => new Option(t, v)));
  el.value = lista.some(([v]) => v === atual) ? atual : '';
}
export const simples = l => l.map(v => [v, v]);
document.querySelectorAll('input.ver').forEach(c => c.onchange = () => $('senha').type = c.checked ? 'text' : 'password');

// ---------- Avisos na tela (substituem as janelas padrão do navegador) ----------
function janela(texto, { tipo = 'info', cancelar = false, campo = null, valor = '', ok = 'OK' } = {}) {
  return new Promise(resolver => {
    const d = document.createElement('dialog');
    d.className = tipo;
    d.innerHTML = '<form method="dialog"><div class="icone"></div><p></p><div class="row"></div></form>';
    d.querySelector('.icone').textContent = { erro: '!', sucesso: '✓', pergunta: '?' }[tipo] || 'i';
    d.querySelector('p').textContent = texto;
    const form = d.querySelector('form'), botoes = d.querySelector('.row');
    let entrada;
    if (campo) {
      entrada = document.createElement('input');
      entrada.type = campo;
      entrada.value = valor;
      entrada.readOnly = Boolean(valor);
      form.insertBefore(entrada, botoes);
    }
    const novo = (rotulo, valorRetorno, classe) => {
      const b = document.createElement('button');
      b.value = valorRetorno; b.textContent = rotulo; b.className = classe;
      botoes.append(b);
    };
    novo(ok, 'ok', tipo === 'erro' ? 'del' : '');
    if (cancelar) novo('Cancelar', '', 'sec');
    d.onclose = () => {
      const confirmou = d.returnValue === 'ok';
      d.remove();
      resolver(campo ? (confirmou ? entrada.value : null) : confirmou);
    };
    document.body.append(d);
    d.showModal();
  });
}
export const aviso = (texto, tipo = 'info') => janela(texto, { tipo });
export const confirmar = texto => janela(texto, { tipo: 'pergunta', cancelar: true, ok: 'Confirmar' });
export const pedir = (texto, campo = 'password', valor = '') =>
  janela(texto, { tipo: 'pergunta', cancelar: !valor, campo, valor });

// Explica a falha de login e mostra o código do Firebase
export function erroLogin(x) {
  const motivos = {
    'auth/invalid-credential': 'Usuário ou senha não conferem.',
    'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns minutos.',
    'auth/network-request-failed': 'Falha de conexão com o Firebase.',
    'auth/user-disabled': 'Este usuário está desativado.',
    'auth/operation-not-allowed': 'O login por e-mail e senha está desativado no Firebase.'
  };
  return (motivos[x.code] || 'Não foi possível entrar.') + '\n\nCódigo: ' + (x.code || x.message);
}

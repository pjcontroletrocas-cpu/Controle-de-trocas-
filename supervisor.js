import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, setPersistence, browserSessionPersistence,
  updatePassword, reauthenticateWithCredential, EmailAuthProvider }
  from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { doc, getDoc, updateDoc, collection, query, where, onSnapshot, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { app, db, $, emailSup, quemAnalisou, aviso, confirmar } from "./comum.js";

const auth = getAuth(app);
let parar = null;
const dataBr = d => d ? d.split('-').reverse().join('/') : '';
const hora = t => t ? t.toDate().toLocaleString('pt-BR') : '';
function mostrar(parte) {
  ['fLogin', 'fNova', 'area'].forEach(i => $(i).classList.toggle('hide', i !== parte));
}

function desenhar(trocas) {
  const cab = ['Solicitante', 'Precisa em / motivo', 'Quem fará a troca', 'Status', ''];
  // pendentes primeiro, depois as mais recentes
  trocas.sort((a, b) => (b.status === 'Pendente') - (a.status === 'Pendente') || (b.criado?.seconds ?? 0) - (a.criado?.seconds ?? 0));
  const t0 = $('tab');
  t0.replaceChildren();
  const topo = t0.insertRow();
  cab.forEach(c => { const th = document.createElement('th'); th.textContent = c; topo.append(th); });
  trocas.forEach(t => {
    const linha = t0.insertRow();
    const botoes = t.status !== 'Pendente' ? [] : [['Aprovar', 'ok', 'Aprovada'], ['Recusar', 'del', 'Recusada']].map(([rotulo, classe, status]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = rotulo; b.className = classe;
      b.onclick = async () => {
        if (!await confirmar(rotulo + ' a troca de ' + t.sNome + '?')) return;
        try {
          await updateDoc(doc(db, 'trocas', t.id), { status, analisadoPor: auth.currentUser.email, analisadoEm: serverTimestamp() });
        } catch (x) { console.error(x); aviso('Não foi possível registrar a decisão.', 'erro'); }
      };
      return b;
    });
    [`${t.sNome} | Mat. ${t.sMat} | ${t.sPosto}`, `${dataBr(t.sData)} - ${t.motivo}`,
      `${t.tNome} | RE ${t.tRe} | ${t.tPosto} | Vai pagar em ${dataBr(t.tData)}`,
      t.analisadoEm ? `${t.status}${quemAnalisou(t)} em ${hora(t.analisadoEm)}` : t.status, botoes
    ].forEach((c, i) => {
      const td = linha.insertCell();
      td.dataset.label = cab[i];
      Array.isArray(c) ? td.append(...c) : td.textContent = c;
    });
  });
  if (!trocas.length) t0.insertRow().insertCell().textContent = 'Nenhuma troca para você.';
}

function entrar(nome) {
  $('eu').textContent = 'Trocas para aprovação - ' + nome;
  mostrar('area');
  parar = onSnapshot(query(collection(db, 'trocas'), where('sSup', '==', nome)),
    s => desenhar(s.docs.map(d => ({ ...d.data(), id: d.id }))),
    x => { console.error(x); aviso('Não foi possível carregar as trocas.', 'erro'); });
}

$('fLogin').onsubmit = async e => {
  e.preventDefault();
  try {
    await setPersistence(auth, browserSessionPersistence);
    await signInWithEmailAndPassword(auth, emailSup($('usuario').value), $('senha').value);
    $('senha').value = '';
  } catch (x) { console.error(x); aviso('Usuário ou senha incorretos, ou sem conexão.', 'erro'); }
};
$('fNova').onsubmit = async e => {
  e.preventDefault();
  const atual = $('provisoria').value, nova = $('nova1').value, user = auth.currentUser;
  if (nova !== $('nova2').value) return aviso('As senhas não são iguais.', 'erro');
  if (nova === atual) return aviso('A nova senha deve ser diferente da recebida.', 'erro');
  try {
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, atual));
    await updatePassword(user, nova);
    const ref = doc(db, 'aprovadores', user.uid);
    await updateDoc(ref, { trocarSenha: false });
    e.target.reset();
    entrar((await getDoc(ref)).data().nome);
  } catch (x) { console.error(x); aviso('Não foi possível salvar. Confira a senha recebida.', 'erro'); }
};
$('sair').onclick = () => signOut(auth).then(() => location.reload());

onAuthStateChanged(auth, async user => {
  parar?.(); parar = null;
  mostrar('fLogin');
  if (!user) return;
  try {
    const acesso = await getDoc(doc(db, 'aprovadores', user.uid));
    if (!acesso.exists()) throw new Error('sem acesso');
    acesso.data().trocarSenha ? mostrar('fNova') : entrar(acesso.data().nome);
  } catch (x) {
    console.error(x);
    aviso('Seu acesso não está liberado. Fale com o administrador.', 'erro');
    signOut(auth);
  }
});

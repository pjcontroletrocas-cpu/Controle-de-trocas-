import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, setPersistence, browserSessionPersistence,
  createUserWithEmailAndPassword, inMemoryPersistence }
  from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { doc, getDoc, setDoc, deleteDoc, collection, onSnapshot, runTransaction, updateDoc, serverTimestamp, query, orderBy }
  from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { app, db, $, vazio, opcoes, simples, emailDe, emailSup, quemAnalisou, aviso, confirmar, pedir, erroLogin } from "./comum.js";
import { firebaseConfig } from "./firebase-config.js";

const auth = getAuth(app);
const refListas = doc(db, 'publico', 'listas');
let L = vazio(), colabs = [], trocas = [], editando = null, parar = [], aprovadores = [];

const digitos = s => String(s).replace(/\D/g, '');
const fmtCpf = s => digitos(s).replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
const mascara = c => '***.' + c.slice(3, 6) + '.' + c.slice(6, 9) + '-**';
const dataBr = d => d ? d.split('-').reverse().join('/') : '';
const hora = t => t ? t.toDate().toLocaleString('pt-BR') : '';
const cpfDe = mat => fmtCpf(colabs.find(c => c.mat === mat)?.cpf || '');
function cpfValido(c) {
  if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  return [9, 10].every(n => {
    let s = 0;
    for (let i = 0; i < n; i++) s += c[i] * (n + 1 - i);
    return (s * 10 % 11) % 10 == c[n];
  });
}
function botao(texto, classe, acao) {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = texto; b.className = classe; b.onclick = acao;
  return b;
}
function tabela(id, cab, linhas) {
  const t = $(id);
  t.replaceChildren();
  if (id === 'tabSol' || id === 'tabColab') t.className = 'cartoes';
  [cab, ...linhas].forEach(l => {
    const r = t.insertRow();
    l.forEach((c, i) => {
      const td = r.insertCell();
      td.dataset.label = cab[i];
      Array.isArray(c) ? td.append(...c) : td.textContent = c;
    });
  });
}
const falhou = x => {
  console.error(x);
  aviso(x.code === 'permission-denied' ? 'Sem permissão. Confira as regras do Firebase.' : x.message, 'erro');
};

// Altera as listas públicas (e, se preciso, o cadastro privado) de uma só vez
async function alterar(fn) {
  await runTransaction(db, async tx => {
    const snap = await tx.get(refListas);
    const dados = { ...vazio(), ...snap.data() };
    fn(dados, tx);
    tx.set(refListas, dados);
  });
}
function gravarColab(dados, tx, c) {
  tx.set(doc(db, 'colaboradores', c.mat), c);
  dados.colabs = dados.colabs.filter(x => x.mat !== c.mat);
  dados.colabs.push({ mat: c.mat, nome: c.nome, cpf: mascara(c.cpf), re: c.re, posto: c.posto });
  if (!dados.postos.includes(c.posto)) dados.postos.push(c.posto);
}
function problema(c, outros) {
  if (!c.mat || !c.nome || !c.re || !c.posto) return 'Preencha todos os campos.';
  if (c.mat.includes('/')) return 'A matrícula não pode ter barra (/).';
  if (!cpfValido(c.cpf)) return 'CPF inválido.';
  if (outros.some(x => x.mat === c.mat || x.cpf === c.cpf || x.re === c.re)) return 'Matrícula, CPF ou RE já cadastrado.';
}

// Usa uma segunda conexão para o administrador não ser desconectado
let authNovo, comAcesso = null;
const usuarioValido = mat => /^[A-Za-z0-9_-]+$/.test(mat);
function gerarSenha() {
  // sem caracteres fáceis de confundir (0/O, 1/l/I)
  const letras = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return [...crypto.getRandomValues(new Uint32Array(10))].map(n => letras[n % letras.length]).join('');
}
// Cria um login sem desconectar o administrador
async function criarLogin(email, senha, colecao, dados) {
  authNovo ??= getAuth(initializeApp(firebaseConfig, 'cadastro'));
  await setPersistence(authNovo, inMemoryPersistence);
  const { user } = await createUserWithEmailAndPassword(authNovo, email, senha);
  try { await setDoc(doc(db, colecao, user.uid), { ...dados, trocarSenha: true }); }
  catch (x) { await user.delete(); throw x; }
  await signOut(authNovo);
}
async function gerarAcesso(c) {
  if (!usuarioValido(c.mat)) throw new Error('A matrícula deve ter só letras, números, - ou _.');
  const senha = gerarSenha();
  await criarLogin(emailDe(c.mat), senha, 'usuarios', { mat: c.mat });
  return senha;
}
const motivoErro = x => x.code === 'auth/email-already-in-use'
  ? 'esta matrícula já tem um login no Firebase Authentication.'
  : x.message;
async function criarAcesso(c) {
  try {
    const senha = await gerarAcesso(c);
    await pedir('Anote e entregue a ' + c.nome + '.\nUsuário: ' + c.mat + '\nSenha provisória (não será mostrada de novo):', 'text', senha);
  } catch (x) { console.error(x); aviso('Acesso não criado: ' + motivoErro(x), 'erro'); }
}
function baixar(nome, linhas) {
  const cel = v => { v = String(v ?? ''); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + linhas.map(l => l.map(cel).join(';')).join('\r\n')], { type: 'text/csv' }));
  a.download = nome;
  a.click();
}
$('gerarPendentes').onclick = async () => {
  if (!comAcesso) return aviso('Aguarde o carregamento dos dados.');
  const pendentes = colabs.filter(c => !comAcesso.has(c.mat));
  if (!pendentes.length) return aviso('Todos os colaboradores já têm acesso.');
  if (!await confirmar('Gerar acesso para ' + pendentes.length + ' colaborador(es)?')) return;
  $('gerarPendentes').disabled = true;
  const linhas = [], erros = [];
  for (const c of pendentes) {
    try { linhas.push([c.nome, c.mat, await gerarAcesso(c)]); }
    catch (x) { console.error(x); erros.push(c.mat + ': ' + motivoErro(x)); }
  }
  if (linhas.length) baixar('acessos_provisorios.csv', [['Nome', 'Usuario', 'Senha provisoria'], ...linhas]);
  $('gerarPendentes').disabled = false;
  aviso(linhas.length + ' acesso(s) criado(s).' + (erros.length ? '\nNão criados:\n' + erros.join('\n') : ''));
};

function desenhar() {
  const cs = [...colabs].sort((a, b) => a.nome.localeCompare(b.nome));
  opcoes('cPosto', simples(L.postos));
  tabela('tabColab', ['Matrícula', 'Nome', 'CPF', 'RE', 'Posto', ''], cs.map(c => [c.mat, c.nome, fmtCpf(c.cpf), c.re, c.posto, [
    ...(comAcesso && !comAcesso.has(c.mat) ? [botao('Criar acesso', 'ok', () => criarAcesso(c))] : []),
    botao('Editar', 'sec', () => {
      editando = c.mat;
      $('cMat').value = c.mat; $('cMat').readOnly = true; $('cNome').value = c.nome;
      $('cCpf').value = fmtCpf(c.cpf); $('cRe').value = c.re; $('cPosto').value = c.posto;
      $('cNome').focus();
    }),
    botao('Excluir', 'del', async () => await confirmar('Excluir ' + c.nome + '?') && alterar((d, tx) => {
      tx.delete(doc(db, 'colaboradores', c.mat));
      d.colabs = d.colabs.filter(x => x.mat !== c.mat);
    }).catch(falhou))
  ]]));
  const comLogin = new Map(aprovadores.map(a => [a.nome, a.usuario]));
  opcoes('tabSup', L.supervisores.map(n => [n, n + (comLogin.has(n) ? ' (usuário: ' + comLogin.get(n) + ')' : ' (sem acesso)')]));
  $('nomesSup').replaceChildren(...L.supervisores.map(n => new Option(n)));
  $('delSup').onclick = async () => {
    const nome = $('tabSup').value;
    if (!nome) return aviso('Escolha um supervisor na lista para excluir.');
    if (!await confirmar('Excluir ' + nome + ' e retirar o acesso dele?')) return;
    try {
      await Promise.all(aprovadores.filter(a => a.nome === nome).map(a => deleteDoc(doc(db, 'aprovadores', a.uid))));
      await alterar(d => d.supervisores = d.supervisores.filter(x => x !== nome));
    } catch (x) { falhou(x); }
  };
  [['tabPosto', 'postos', 'delPosto'], ['tabMotivo', 'motivos', 'delMotivo']].forEach(([id, k, del]) => {
    opcoes(id, simples(L[k]));
    $(del).onclick = async () => {
      const v = $(id).value;
      if (!v) return aviso('Escolha um item na lista para excluir.');
      if (await confirmar('Excluir "' + v + '"?')) alterar(d => d[k] = d[k].filter(x => x !== v)).catch(falhou);
    };
  });
  tabela('tabSol', ['Protocolo', 'Solicitante', 'Precisa em / motivo', 'Quem fará a troca', 'Supervisor', 'Status', ''], trocas.map(t => [
    t.id,
    `${t.sNome} | Mat. ${t.sMat} | CPF ${cpfDe(t.sMat)} | ${t.sPosto}`,
    `${dataBr(t.sData)} - ${t.motivo}`,
    `${t.tNome} | RE ${t.tRe} | ${t.tPosto} | Vai pagar em ${dataBr(t.tData)}`,
    t.sSup === t.tSup ? t.sSup : `${t.sSup} / ${t.tSup}`,
    t.analisadoEm ? `${t.status}${quemAnalisou(t)} em ${hora(t.analisadoEm)}` : t.status,
    (t.status === 'Pendente' ? [['Aprovar', 'ok', 'Aprovada'], ['Recusar', 'del', 'Recusada']] : []).map(([rotulo, classe, status]) =>
      botao(rotulo, classe + ' noprint', async () => {
        if (!await confirmar(rotulo + ' a troca de ' + t.sNome + '? A decisão não pode ser desfeita pelo painel.')) return;
        updateDoc(doc(db, 'trocas', t.id),
          { status, analisadoPor: auth.currentUser.email, analisadoEm: serverTimestamp() }).catch(falhou);
      }))
  ]));
}

$('fColab').onsubmit = async e => {
  e.preventDefault();
  const c = { mat: $('cMat').value.trim(), nome: $('cNome').value.trim(), cpf: digitos($('cCpf').value),
    re: $('cRe').value.trim(), posto: $('cPosto').value };
  const erro = problema(c, colabs.filter(x => x.mat !== editando));
  if (erro) return aviso(erro);
  const novo = !editando;
  try { await alterar((d, tx) => gravarColab(d, tx, c)); e.target.reset(); } catch (x) { return falhou(x); }
  if (novo && !comAcesso?.has(c.mat)) await criarAcesso(c);
  else aviso('Colaborador salvo.', 'sucesso');
};
$('fColab').onreset = () => { editando = null; $('cMat').readOnly = false; };

$('fSup').onsubmit = async e => {
  e.preventDefault();
  const digitado = $('novoSup').value.trim(), usuario = $('supUsuario').value.trim().toLowerCase(), senha = $('supSenha').value;
  const nome = L.supervisores.find(n => n.toLocaleLowerCase() === digitado.toLocaleLowerCase()) || digitado;
  if (!nome) return aviso('Informe o nome do supervisor.', 'erro');
  if (!usuarioValido(usuario)) return aviso('O usuário deve ter só letras sem acento, números, - ou _ (sem espaços).', 'erro');
  if (aprovadores.some(a => a.nome === nome)) return aviso('Este supervisor já tem acesso. Para trocar a senha, exclua e crie com outro usuário.', 'erro');
  const botaoCriar = e.target.querySelector('button:not([type])');
  botaoCriar.disabled = true;
  try {
    await criarLogin(emailSup(usuario), senha, 'aprovadores', { nome, usuario });
    await alterar(d => { if (!d.supervisores.includes(nome)) d.supervisores.push(nome); });
    e.target.reset();
    aviso('Acesso criado para ' + nome + '.\nUsuário: ' + usuario + '\nPágina: supervisor.html', 'sucesso');
  } catch (x) {
    console.error(x);
    x.code === 'auth/email-already-in-use' ? aviso('Este usuário já foi usado. Escolha outro.', 'erro') : falhou(x);
  }
  botaoCriar.disabled = false;
};

[['fPosto', 'novoPosto', 'postos'], ['fMotivo', 'novoMotivo', 'motivos']]
  .forEach(([form, campo, k]) => $(form).onsubmit = async e => {
    e.preventDefault();
    const v = $(campo).value.trim();
    if (!v) return;
    try { await alterar(d => { if (!d[k].includes(v)) d[k].push(v); }); $(campo).value = ''; } catch (x) { falhou(x); }
  });

$('impCsv').onchange = async e => {
  const arq = e.target.files[0];
  if (!arq) return;
  const buf = await arq.arrayBuffer();
  let txt;
  try { txt = new TextDecoder('utf-8', { fatal: true }).decode(buf); }
  catch { txt = new TextDecoder('windows-1252').decode(buf); }
  const novos = [], erros = [];
  txt.split(/\r?\n/).forEach((linha, n) => {
    if (n === 0 || !linha.trim()) return;
    const [mat = '', nome = '', cpf = '', re = '', posto = ''] = linha.split(';').map(v => v.trim());
    const c = { mat, nome, cpf: digitos(cpf).padStart(11, '0'), re, posto };
    problema(c, [...colabs, ...novos]) ? erros.push(n + 1) : novos.push(c);
  });
  try {
    for (let i = 0; i < novos.length; i += 200)
      await alterar((d, tx) => novos.slice(i, i + 200).forEach(c => gravarColab(d, tx, c)));
    aviso(novos.length + ' importado(s).' + (erros.length ? ' Linhas ignoradas: ' + erros.join(', ') : ''));
  } catch (x) { falhou(x); }
  e.target.value = '';
};

$('csvSol').onclick = () => {
  const cab = ['Protocolo', 'Registrado em', 'Status', 'Matricula', 'Nome', 'CPF', 'Posto', 'Motivo', 'Data em que precisa da troca',
    'Supervisor', 'Substituto', 'RE', 'Posto substituto', 'Data em que o substituto vai pagar', 'Analisado por', 'Analisado em'];
  const linhas = trocas.map(t => [t.id, hora(t.criado), t.status, t.sMat, t.sNome, cpfDe(t.sMat), t.sPosto, t.motivo, dataBr(t.sData),
    t.sSup, t.tNome, t.tRe, t.tPosto, dataBr(t.tData), t.analisadoPor, hora(t.analisadoEm)]);
  baixar('trocas.csv', [cab, ...linhas]);
};
$('imprimir').onclick = () => print();
$('sair').onclick = () => signOut(auth);

$('fLogin').onsubmit = async e => {
  e.preventDefault();
  try {
    await setPersistence(auth, browserSessionPersistence);
    await signInWithEmailAndPassword(auth, $('email').value, $('senha').value);
    $('senha').value = '';
  } catch (x) { console.error(x); aviso(erroLogin(x), 'erro'); }
};

onAuthStateChanged(auth, async user => {
  parar.forEach(p => p()); parar = [];
  L = vazio(); colabs = []; trocas = []; aprovadores = []; comAcesso = null; desenhar();
  $('painel').classList.add('hide'); $('fLogin').classList.remove('hide');
  if (!user) return;
  try {
    if (!(await getDoc(doc(db, 'admins', user.uid))).exists()) {
      aviso('Este usuário não é administrador.', 'erro');
      return signOut(auth);
    }
  } catch (x) { return falhou(x); }
  $('painel').classList.remove('hide'); $('fLogin').classList.add('hide');
  parar = [
    onSnapshot(collection(db, 'aprovadores'), s => { aprovadores = s.docs.map(d => ({ ...d.data(), uid: d.id })); desenhar(); }, falhou),
    onSnapshot(collection(db, 'usuarios'), s => { comAcesso = new Set(s.docs.map(d => d.data().mat)); desenhar(); }, falhou),
    onSnapshot(refListas, s => { L = { ...vazio(), ...s.data() }; desenhar(); }, falhou),
    onSnapshot(collection(db, 'colaboradores'), s => { colabs = s.docs.map(d => d.data()); desenhar(); }, falhou),
    onSnapshot(query(collection(db, 'trocas'), orderBy('criado', 'desc')),
      s => { trocas = s.docs.map(d => ({ ...d.data(), id: d.id })); desenhar(); }, falhou)
  ];
});

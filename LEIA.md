# Sistema de Trocas (GitHub Pages + Firebase)

## 1. Firebase (console.firebase.google.com)
1. Crie um projeto.
2. **Authentication** > Método de login > ative **E-mail/senha**.
3. **Authentication** > Usuários > Adicionar usuário (o administrador). Copie o **UID** dele.
4. **Firestore Database** > Criar banco de dados > modo de produção (região São Paulo, `southamerica-east1`).
5. Firestore > **Regras**: apague tudo, cole o conteúdo de `firestore.rules` e clique em **Publicar**.
6. Firestore > Dados > Iniciar coleção `admins`. ID do documento = o UID copiado. Campo: `nome` (texto).
7. Configurações do projeto > Seus apps > **Web** (`</>`). Copie os valores para `firebase-config.js`.

## 2. GitHub
1. Crie um repositório e envie: `index.html`, `admin.html`, `estilo.css`, `comum.js`, `colaborador.js`, `admin.js`, `firebase-config.js`.
2. Settings > Pages > Deploy from a branch > `main` / `(root)` > Save.
3. No Firebase: Authentication > Configurações > Domínios autorizados > adicione `SEUUSUARIO.github.io`.

Endereços:
- Colaboradores: `https://SEUUSUARIO.github.io/REPOSITORIO/`
- Administrador: `https://SEUUSUARIO.github.io/REPOSITORIO/admin.html`

## 3. Primeiro uso
Entre como administrador e cadastre supervisores, postos, motivos e colaboradores.
Ao salvar um colaborador novo, o sistema gera o acesso: **usuário = matrícula** e uma senha provisória
aleatória, mostrada uma única vez. No primeiro acesso, o colaborador é obrigado a criar a própria senha.

**Importação por CSV:** depois de importar, clique em **Gerar acessos pendentes**. Um arquivo com
usuários e senhas provisórias é baixado. Entregue cada senha individualmente e apague o arquivo.
O Firebase limita a criação de muitas contas em pouco tempo; se alguns falharem, repita mais tarde.

**Senha esquecida:** em Authentication > Usuários, exclua `MATRICULA@trocas.example.com`
e clique em **Nova senha** na lista de colaboradores. O histórico é mantido.

## Cuidados
- **Nunca** envie para o GitHub planilhas, CSV ou qualquer arquivo com dados de colaboradores.
- Os valores de `firebase-config.js` podem ser públicos; a proteção vem das regras. Não publique chaves de "conta de serviço".
- Teste com dados fictícios antes de cadastrar CPFs reais.

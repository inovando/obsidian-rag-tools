# ☁️ Guia de Sincronização Unificada: Google Drive + Rclone + Obsidian RAG

Este documento detalha como configurar um **repositório unificado de documentações e notas técnicas no Google Drive Pessoal**, sincronizado automaticamente via **Rclone** com o seu ambiente local de desenvolvimento.

Com esta arquitetura, **qualquer agente LLM** (*Claude Desktop, Antigravity, CODEX, Cursor, OpenCode, VS Code, etc.*) em **qualquer máquina** acessará a mesma base de conhecimento atualizada 24/7.

---

## 🎯 Por que usar a Sincronização Espelhada com Rclone?

O motor de RAG (`obsidian-rag-tools`) precisa ler notas Markdown em **milissegundos** no disco local para:
1. Gerar vetores de embeddings semânticos (`@xenova/transformers`).
2. Executar busca híbrida RRF (BM25 + Cosseno) em tempo real durante o prompt da IA.
3. Garantir validação estrita de schema (`validate_vault`).

Usar o **Rclone** em modo de **Sincronização Bi-direcional (`bisync`)** ou **Pasta Espelhada** traz o melhor dos dois mundos:
- 🚀 **Velocidade Local**: Leitura e escrita instantâneas no disco para os agentes de IA.
- ☁️ **Nuvem Unificada**: Sincronização transparente com o Google Drive pessoal em segundo plano.
- 🤖 **Acesso Multi-Agente & Multi-Máquina**: Edições feitas pelo Claude em um Mac ou pelo Antigravity em um Linux sincronizam no mesmo repositório no Drive.

---

## 🛠️ Passo 1: Instalar o Rclone

### Linux (Ubuntu/Debian)
```bash
sudo apt update && sudo apt install -y rclone
# Ou via script oficial da Rclone:
curl https://rclone.org/install.sh | sudo bash
```

### macOS (Homebrew)
```bash
brew install rclone
```

### Windows (Winget ou PowerShell)
```powershell
winget install RClone.RClone
```

Verifique a instalação:
```bash
rclone --version
```

---

## 🔐 Passo 2: Configurar o Remote do Google Drive

Execute o assistente de configuração interativo no terminal:
```bash
rclone config
```

Siga os passos abaixo:
1. Digite `n` para criar um **New remote**.
2. Nomeie o remote (exemplo: `gdrive`).
3. Escolha o tipo de armazenamento: Procure por **`Google Drive`** (digite `drive` ou o número correspondente).
4. **client_id** e **client_secret**: Deixe em branco (pressione Enter) para usar o ID padrão do Rclone, ou insira suas credenciais da GCP se preferir cota dedicada.
5. **scope**: Escolha a opção `1` (`drive` — acesso total para ler e escrever arquivos).
6. **service_account_file**: Deixe em branco.
7. **Edit advanced config?**: Digite `n`.
8. **Use auto config?**: Digite `y`. O navegador abrirá automaticamente para você fazer login na sua conta pessoal do Google Drive e autorizar o Rclone.
9. **Configure this as a Shared Drive?**: Digite `n`.
10. Confirme as configurações com `y` e saia com `q`.

Para testar se o remote está funcionando:
```bash
rclone lsd gdrive:
```

---

## 📁 Passo 3: Inicializar a Pasta Espelhada Local

Crie o diretório local onde o repositório do Obsidian RAG ficará espelhado (exemplo: `~/GoogleDrive/obsidian-rag`):

```bash
npx obsidian-rag-drive init ~/GoogleDrive/obsidian-rag
```

Isso criará a estrutura base de pastas:
```
~/GoogleDrive/obsidian-rag/
├── references/        # Notas técnicas RAG modulares
├── templates/         # Templates de notas e YAML frontmatter
└── .agents/           # Diretrizes, perfis e skills de IA
```

---

## 🔄 Passo 4: Primeira Sincronização com o Google Drive

Crie a pasta remota no seu Google Drive (caso não exista) e execute a sincronização inicial:

```bash
# 1. Copiar estrutura local inicial para o Google Drive
rclone copy ~/GoogleDrive/obsidian-rag gdrive:obsidian-rag --verbose

# 2. Testar a Sincronização Bi-direcional (bisync)
rclone bisync ~/GoogleDrive/obsidian-rag gdrive:obsidian-rag --resync --resync-mode path1 --verbose --check-access
```

`--resync` é necessário apenas nessa primeira execução. O modo `path1` mantém a cópia local em conflitos. Revise os caminhos e rode primeiro com `--dry-run` se já houver arquivos diferentes nos dois lados. As execuções seguintes devem omitir `--resync` e `--resync-mode`.

---

## 🤖 Passo 5: Configurar o Sincronizador Automático em Background

Para garantir que as notas lidas e escritas pelas IAs sejam sincronizadas continuamente sem intervenção manual, crie o script daemon automático.

### Gerando os Scripts Nativamente via CLI
No diretório do seu vault, rode:
```bash
npx obsidian-rag-drive gen-script
```

Isso gerará os arquivos:
1. `sync-gdrive.sh`: Script que executa `rclone bisync` a cada ciclo.
2. `obsidian-rag-sync.service`: Unidade do `systemd` para Linux.

### Ativando o Daemon no Linux (`systemd --user`)
```bash
mkdir -p ~/.config/systemd/user/
cp obsidian-rag-sync.service ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now obsidian-rag-sync.service
```

Para checar o status do daemon de sincronização:
```bash
systemctl --user status obsidian-rag-sync.service
tail -f ~/.obsidian-rag-sync.log
```

### Alternativa via Cron Job (Linux / macOS)
Se preferir usar `cron`, edite as tarefas (`crontab -e`) e adicione para rodar a cada 5 minutos:
```cron
*/5 * * * * rclone bisync ~/GoogleDrive/obsidian-rag gdrive:obsidian-rag --check-access >> ~/.obsidian-rag-sync.log 2>&1
```

---

## ⚙️ Passo 6: Apontar os Agentes de IA para a Pasta do Google Drive

Agora configure os seus clientes de LLM para utilizarem a pasta espelhada do Google Drive como o `OBSIDIAN_VAULT_PATH`.

No terminal, execute:
```bash
# Configurar Claude Desktop, Cursor, Antigravity, OpenCode, VS Code, etc.
npx obsidian-rag-setup ~/GoogleDrive/obsidian-rag
```

Defina também no seu arquivo de perfil (`~/.bashrc` ou `~/.zshrc`):
```bash
export OBSIDIAN_VAULT_PATH="$HOME/GoogleDrive/obsidian-rag"
```

---

## 📊 Diagnóstico e Status (`obsidian-rag-drive`)

Você pode usar o comando `obsidian-rag-drive status` a qualquer momento para validar o ambiente:

```bash
npx obsidian-rag-drive status
```

**Exemplo de Saída**:
```text
======================================================
☁️  Obsidian RAG Tools — Sincronização Google Drive
======================================================

📍 Diretório de Vault Ativo:
   /home/usuario/GoogleDrive/obsidian-rag

🔍 Status dos Componentes:
   - Variável OBSIDIAN_VAULT_PATH: ✅ Configurada
   - Estrutura de Vault (references/ e templates/): ✅ Válida
   - CLI Rclone: ✅ Instalado (rclone v1.68.0)
   - Remotes Rclone Configurados: gdrive:
```

---

## 💡 Fluxo de Trabalho Multi-Agente / Multi-Máquina

1. **Agente A (Antigravity no Notebook)**: Cria uma nota sobre AdonisJS 7 via `write_note`.
2. **Sync em Background**: O `rclone bisync` envia a nota para o Google Drive pessoal em até 60 segundos.
3. **Agente B (Claude Desktop no Desktop)**: Ao responder uma dúvida, busca no vault via `query_knowledge_base` e encontra a nota sincronizada do Google Drive.
4. **Consistência RAG**: Todo o ecossistema compartilha o mesmo repositório vivo de documentações técnicas!

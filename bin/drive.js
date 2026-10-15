#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execSync } = require('child_process');

function resolveVaultPath() {
  if (process.env.OBSIDIAN_VAULT_PATH) {
    return path.resolve(process.env.OBSIDIAN_VAULT_PATH);
  }
  if (process.env.VAULT_PATH) {
    return path.resolve(process.env.VAULT_PATH);
  }
  return process.cwd();
}

function checkRcloneInstalled() {
  try {
    const versionOutput = execSync('rclone --version', { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] });
    const firstLine = versionOutput.split('\n')[0];
    return { installed: true, version: firstLine };
  } catch (err) {
    return { installed: false, version: null };
  }
}

function showStatus() {
  const vaultPath = resolveVaultPath();
  const rcloneInfo = checkRcloneInstalled();

  console.log(`📍 Diretório de Vault Ativo:`);
  console.log(`   ${vaultPath}\n`);

  console.log(`🔍 Status dos Componentes:`);
  console.log(`   - Variável OBSIDIAN_VAULT_PATH: ${process.env.OBSIDIAN_VAULT_PATH ? '✅ Configurada' : 'ℹ️ Não definida (usando diretório atual)'}`);

  const hasTemplates = fs.existsSync(path.join(vaultPath, 'templates'));
  const hasReferences = fs.existsSync(path.join(vaultPath, 'references'));
  console.log(`   - Estrutura de Vault (references/ e templates/): ${hasTemplates && hasReferences ? '✅ Válida' : '⚠️ Incompleta'}`);

  if (rcloneInfo.installed) {
    console.log(`   - CLI Rclone: ✅ Instalado (${rcloneInfo.version})`);
    try {
      const remotes = execSync('rclone listremotes', { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] }).trim();
      const remoteList = remotes ? remotes.split('\n').map(r => r.trim()).join(', ') : 'Nenhum remote configurado';
      console.log(`   - Remotes Rclone Configurados: ${remoteList}`);
    } catch (e) {
      console.log(`   - Remotes Rclone Configurados: ⚠️ Não foi possível listar remotes`);
    }
  } else {
    console.log(`   - CLI Rclone: ⚠️ Não encontrado no PATH do sistema`);
    console.log(`     (Consulte 'obsidian-rag-drive guide' para instruções de instalação do Rclone)`);
  }

  console.log(`\n💡 Comandos Disponíveis:`);
  console.log(`   npx obsidian-rag-drive status         # Exibe este diagnóstico`);
  console.log(`   npx obsidian-rag-drive init <caminho> # Inicializa espelhamento no caminho especificado`);
  console.log(`   npx obsidian-rag-drive gen-script     # Gera scripts automáticos de sync e systemd/cron`);
  console.log(`   npx obsidian-rag-drive guide          # Exibe o guia completo de configuração do Rclone`);
}

function initDriveMirror(targetPathArg) {
  if (!targetPathArg) {
    console.error(`❌ Erro: Por favor especifique o caminho da pasta espelhada do Google Drive.`);
    console.error(`Exemplo: npx obsidian-rag-drive init ~/GoogleDrive/obsidian-rag\n`);
    process.exit(1);
  }

  const targetPath = path.resolve(targetPathArg);
  console.log(`⚙️ Inicializando pasta espelhada em: ${targetPath}`);

  if (!fs.existsSync(targetPath)) {
    fs.mkdirSync(targetPath, { recursive: true });
    console.log(`✅ Diretório criado: ${targetPath}`);
  }

  const referencesDir = path.join(targetPath, 'references');
  const templatesDir = path.join(targetPath, 'templates');
  const agentsDir = path.join(targetPath, '.agents');

  if (!fs.existsSync(referencesDir)) fs.mkdirSync(referencesDir, { recursive: true });
  if (!fs.existsSync(templatesDir)) fs.mkdirSync(templatesDir, { recursive: true });
  if (!fs.existsSync(agentsDir)) fs.mkdirSync(agentsDir, { recursive: true });

  console.log(`✅ Estrutura básica (references/, templates/, .agents/) garantida.`);

  console.log(`\n📌 Próximos Passos recomendados:`);
  console.log(`1. Adicione a variável de ambiente no seu shell (~/.bashrc, ~/.zshrc ou .env):`);
  console.log(`   export OBSIDIAN_VAULT_PATH="${targetPath}"`);
  console.log(`2. Rode a configuração dos agentes apontando para esta pasta:`);
  console.log(`   npx obsidian-rag-setup "${targetPath}"`);
  console.log(`3. Configure o Rclone para sincronizar a pasta local com seu Google Drive pessoal:`);
  console.log(`   npx obsidian-rag-drive guide\n`);
}

function generateSyncScript(currentDir = process.cwd()) {
  const scriptPath = path.join(currentDir, 'sync-gdrive.sh');
  const servicePath = path.join(currentDir, 'obsidian-rag-sync.service');

  const shContent = `#!/usr/bin/env bash
# Script de Sincronização Bi-direcional do Obsidian RAG com o Google Drive via Rclone
# Remova o # da linha abaixo e ajuste o nome do seu remote rclone (ex: gdrive:obsidian-rag)

REMOTE_NAME="\${RCLONE_REMOTE:-gdrive:obsidian-rag}"
LOCAL_PATH="\${OBSIDIAN_VAULT_PATH:-${currentDir}}"
LOG_PATH="\${HOME}/.obsidian-rag-sync.log"

echo "[\$(date -Iseconds)] Iniciando sincronização bi-direcional Rclone..." >> "\$LOG_PATH"

if command -v rclone &> /dev/null; then
  # Executa o bisync (sincronização nos dois sentidos)
  rclone bisync "\$LOCAL_PATH" "\$REMOTE_NAME" \\
    --verbose \\
    --check-access \\
    --slow-hash-sync-only >> "\$LOG_PATH" 2>&1

  EXIT_CODE=\$?
  if [ \$EXIT_CODE -eq 0 ]; then
    echo "[\$(date -Iseconds)] Sincronização concluída com sucesso!" >> "\$LOG_PATH"
  else
    echo "[\$(date -Iseconds)] Erro na sincronização (Exit code: \$EXIT_CODE)." >> "\$LOG_PATH"
  fi
else
  echo "[\$(date -Iseconds)] Erro: rclone não encontrado no PATH!" >> "\$LOG_PATH"
fi
`;

  const serviceContent = `[Unit]
Description=Obsidian RAG Google Drive Sync Daemon
After=network-online.target

[Service]
Type=simple
ExecStart=${path.join(currentDir, 'sync-gdrive.sh')}
Restart=always
RestartSec=60

[Install]
WantedBy=default.target
`;

  fs.writeFileSync(scriptPath, shContent, { mode: 0o755 });
  fs.writeFileSync(servicePath, serviceContent, 'utf8');

  console.log(`✅ Script de sincronização gerado em: ${scriptPath}`);
  console.log(`✅ Exemplo de serviço systemd gerado em: ${servicePath}`);
  console.log(`\n💡 Para ativar no Linux (systemd user daemon):`);
  console.log(`   mkdir -p ~/.config/systemd/user/`);
  console.log(`   cp obsidian-rag-sync.service ~/.config/systemd/user/`);
  console.log(`   systemctl --user daemon-reload`);
  console.log(`   systemctl --user enable --now obsidian-rag-sync.service\n`);
}

function showGuide() {
  const docsGuidePath = path.resolve(__dirname, '..', 'docs', 'GOOGLE_DRIVE_RCLONE_GUIDE.md');
  if (fs.existsSync(docsGuidePath)) {
    const content = fs.readFileSync(docsGuidePath, 'utf8');
    console.log(content);
  } else {
    console.log(`📖 Consulte a documentação completa no repositório em: docs/GOOGLE_DRIVE_RCLONE_GUIDE.md`);
  }
}

function main() {
  const args = process.argv.slice(2);
  const command = args[0] || 'status';
  console.log(`\n======================================================`);
  console.log(`☁️  Obsidian RAG Tools — Sincronização Google Drive`);
  console.log(`======================================================\n`);

  switch (command) {
    case 'init':
      initDriveMirror(args[1]);
      break;
    case 'gen-script':
      generateSyncScript();
      break;
    case 'guide':
      showGuide();
      break;
    case 'status':
    default:
      showStatus();
      break;
  }
}

if (require.main === module) main();

module.exports = { generateSyncScript };

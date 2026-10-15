#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const os = require('os');
const MCP_PROFILE = process.env.OBSIDIAN_MCP_PROFILE || 'core';
const MCP_GUIDE_START = '<!-- OBSIDIAN RAG MCP 2.0 START -->';
const MCP_GUIDE_END = '<!-- OBSIDIAN RAG MCP 2.0 END -->';

function getMcpEnv(vaultRoot) {
  return {
    OBSIDIAN_VAULT_PATH: vaultRoot,
    OBSIDIAN_MCP_PROFILE: MCP_PROFILE,
    ...(process.env.OBSIDIAN_MCP_TELEMETRY === '1' ? { OBSIDIAN_MCP_TELEMETRY: '1' } : {})
  };
}

function updateAgentInstructions(vaultRoot, relativePath, fallbackToAgents = true) {
  const filePath = path.join(vaultRoot, relativePath);
  const packageAgents = path.resolve(__dirname, '..', 'templates', 'AGENTS.md');
  const guidePath = path.resolve(__dirname, '..', 'docs', 'agent-usage-v2.md');
  let content = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
  if (!content && fallbackToAgents && fs.existsSync(packageAgents)) content = fs.readFileSync(packageAgents, 'utf8');
  const guide = fs.existsSync(guidePath) ? fs.readFileSync(guidePath, 'utf8').trim() : '';
  if (!guide) return;
  const block = `${MCP_GUIDE_START}\n${guide}\n${MCP_GUIDE_END}`;
  const managedBlock = new RegExp(`${MCP_GUIDE_START}[\\s\\S]*?${MCP_GUIDE_END}`, 'm');
  content = managedBlock.test(content) ? content.replace(managedBlock, block) : `${content.trim()}\n\n${block}\n`;
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, 'utf8');
}

// Obter raiz do vault
const targetDir = process.argv[2] ? path.resolve(process.argv[2]) : process.cwd();

console.log(`\n======================================================`);
console.log(`Iniciando Setup do MCP e Regras de LLM em:`);
console.log(`${targetDir}`);
console.log(`======================================================\n`);

// 1. Validar se o diretório do vault existe e possui estrutura básica
const templatesDir = path.join(targetDir, 'templates');
const referencesDir = path.join(targetDir, 'references');

if (!fs.existsSync(templatesDir) && !fs.existsSync(referencesDir)) {
  console.warn(`⚠️ O diretório atual não parece conter a estrutura de um Obsidian Vault (templates/ ou references/).`);
  console.log(`Dica: Rode 'npx @inovan.do/obsidian-rag-tools obsidian-rag-init' primeiro para inicializar.\n`);
}

// 2. Determinar comandos e argumentos baseados no modo de execução (Dev vs Prod)
const isDev = !__dirname.includes('node_modules');
const absoluteMcpPath = path.resolve(__dirname, 'mcp.js');

let mcpCommand = 'npx';
let mcpArgs = ['-y', '--package=@inovan.do/obsidian-rag-tools', 'obsidian-rag-mcp'];

if (isDev) {
  mcpCommand = 'node';
  mcpArgs = [absoluteMcpPath];
}

console.log(`Modo de execução detectado: ${isDev ? 'DESENVOLVIMENTO (Local)' : 'PRODUÇÃO (NPM)'}`);
console.log(`Comando MCP a ser configurado: ${mcpCommand} ${mcpArgs.join(' ')}\n`);

// --- CONFIGURAÇÃO CLAUDE DESKTOP ---
function getClaudeConfigPath() {
  const home = os.homedir();
  if (process.platform === 'darwin') {
    return path.join(home, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json');
  } else if (process.platform === 'win32') {
    const appdata = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
    return path.join(appdata, 'Claude', 'claude_desktop_config.json');
  } else {
    return path.join(home, '.config', 'Claude', 'claude_desktop_config.json');
  }
}

function setupClaudeDesktop(vaultRoot, command, args) {
  const configPath = getClaudeConfigPath();
  const configDir = path.dirname(configPath);

  try {
    if (!fs.existsSync(configDir)) {
      fs.mkdirSync(configDir, { recursive: true });
    }

    let config = { mcpServers: {} };
    if (fs.existsSync(configPath)) {
      const content = fs.readFileSync(configPath, 'utf8');
      config = JSON.parse(content) || { mcpServers: {} };
      if (!config.mcpServers) config.mcpServers = {};
      
      // Criar backup antes de modificar
      fs.copyFileSync(configPath, configPath + '.bak');
    }

    config.mcpServers['obsidian-rag'] = {
      command: command,
      args: args,
      env: getMcpEnv(vaultRoot)
    };

    fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8');
    console.log(`✅ MCP configurado no Claude Desktop!`);
    console.log(`   Arquivo: ${configPath}`);
    if (fs.existsSync(configPath + '.bak')) {
      console.log(`   [Backup criado em ${configPath}.bak]`);
    }
  } catch (err) {
    console.warn(`❌ Falha ao configurar Claude Desktop: ${err.message}`);
  }
}

// --- CONFIGURAÇÃO CURSOR (.cursorrules e instruções) ---
function setupCursorRules(vaultRoot) {
  try {
    updateAgentInstructions(vaultRoot, 'AGENTS.md');
    updateAgentInstructions(vaultRoot, '.cursorrules');
    updateAgentInstructions(vaultRoot, 'CLAUDE.md', false);
    console.log(`✅ Regras MCP 2.0 atualizadas em AGENTS.md, .cursorrules e CLAUDE.md!`);
  } catch (err) {
    console.warn(`❌ Falha ao gerar .cursorrules: ${err.message}`);
  }
}

// --- CONFIGURAÇÃO DIRETRIZES DO PROJETO E LINGUAGEM (.agents/guidelines/) ---
function setupGuidelinesStructure(vaultRoot) {
  const guidelinesDir = path.join(vaultRoot, '.agents', 'guidelines');
  const langDir = path.join(guidelinesDir, 'languages');
  const projDir = path.join(guidelinesDir, 'projects');

  try {
    if (!fs.existsSync(langDir)) fs.mkdirSync(langDir, { recursive: true });
    if (!fs.existsSync(projDir)) fs.mkdirSync(projDir, { recursive: true });

    const localGuidelines = path.resolve(__dirname, '..', 'templates', 'guidelines');
    if (fs.existsSync(localGuidelines)) {
      // Copia arquivos padrão se não existirem
      const codeStyleSrc = path.join(localGuidelines, 'code-style.md');
      const codeStyleDest = path.join(guidelinesDir, 'code-style.md');
      if (fs.existsSync(codeStyleSrc) && !fs.existsSync(codeStyleDest)) {
        fs.copyFileSync(codeStyleSrc, codeStyleDest);
      }

      const tsSrc = path.join(localGuidelines, 'languages', 'typescript.md');
      const tsDest = path.join(langDir, 'typescript.md');
      if (fs.existsSync(tsSrc) && !fs.existsSync(tsDest)) {
        fs.copyFileSync(tsSrc, tsDest);
      }
    }
    console.log(`✅ Diretrizes de Linguagens e Projetos (.agents/guidelines/) inicializadas!`);
  } catch (err) {
    console.warn(`❌ Falha ao inicializar diretrizes: ${err.message}`);
  }
}

// --- CONFIGURAÇÃO CODEX / COPILOT INSTRUCTIONS ---
function setupCopilotInstructions(vaultRoot) {
  try {
    updateAgentInstructions(vaultRoot, '.github/copilot-instructions.md');
    console.log(`✅ Regras MCP 2.0 atualizadas para GitHub Copilot/Codex!`);
  } catch (err) {
    console.warn(`❌ Falha ao gerar regras do Copilot: ${err.message}`);
  }
}

// --- CONFIGURAÇÃO VS CODE / OPENCODE (Continue & Cline / Roo Code) ---
function setupVsCodeMcp(vaultRoot, command, args) {
  const home = os.homedir();
  
  // 1. Continue Extension (~/.continue/config.json)
  const continueConfigPath = path.join(home, '.continue', 'config.json');
  if (fs.existsSync(continueConfigPath)) {
    try {
      const content = fs.readFileSync(continueConfigPath, 'utf8');
      const config = JSON.parse(content);
      if (!config.mcpServers) config.mcpServers = [];

      config.mcpServers = config.mcpServers.filter(s => s.name !== 'obsidian-rag');
      config.mcpServers.push({
        name: 'obsidian-rag',
        command: command,
        args: args,
        env: getMcpEnv(vaultRoot)
      });

      fs.copyFileSync(continueConfigPath, continueConfigPath + '.bak');
      fs.writeFileSync(continueConfigPath, JSON.stringify(config, null, 2), 'utf8');
      console.log(`✅ MCP configurado na extensão Continue (~/.continue/config.json)!`);
    } catch (err) {
      console.warn(`❌ Falha ao configurar extensão Continue: ${err.message}`);
    }
  }

  // 2. Cline / Roo Code
  const pathsToCheck = [];
  if (process.platform === 'darwin') {
    pathsToCheck.push(
      path.join(home, 'Library', 'Application Support', 'Code', 'User', 'globalStorage', 'saoudrizwan.claude-dev', 'settings', 'cline_mcp_settings.json'),
      path.join(home, 'Library', 'Application Support', 'Code', 'User', 'globalStorage', 'rooveterinaryinc.roo-cline', 'settings', 'cline_mcp_settings.json')
    );
  } else if (process.platform === 'win32') {
    const appdata = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
    pathsToCheck.push(
      path.join(appdata, 'Code', 'User', 'globalStorage', 'saoudrizwan.claude-dev', 'settings', 'cline_mcp_settings.json'),
      path.join(appdata, 'Code', 'User', 'globalStorage', 'rooveterinaryinc.roo-cline', 'settings', 'cline_mcp_settings.json')
    );
  } else {
    // Linux
    pathsToCheck.push(
      path.join(home, '.config', 'Code', 'User', 'globalStorage', 'saoudrizwan.claude-dev', 'settings', 'cline_mcp_settings.json'),
      path.join(home, '.config', 'Code', 'User', 'globalStorage', 'rooveterinaryinc.roo-cline', 'settings', 'cline_mcp_settings.json'),
      path.join(home, '.config', 'VSCodium', 'User', 'globalStorage', 'saoudrizwan.claude-dev', 'settings', 'cline_mcp_settings.json'),
      path.join(home, '.config', 'opencode', 'User', 'globalStorage', 'saoudrizwan.claude-dev', 'settings', 'cline_mcp_settings.json')
    );
  }

  for (const configPath of pathsToCheck) {
    if (fs.existsSync(configPath)) {
      try {
        const fileContent = fs.readFileSync(configPath, 'utf8');
        const config = JSON.parse(fileContent) || { mcpServers: {} };
        if (!config.mcpServers) config.mcpServers = {};

        config.mcpServers['obsidian-rag'] = {
          command: command,
          args: args,
          env: getMcpEnv(vaultRoot)
        };

        fs.copyFileSync(configPath, configPath + '.bak');
        fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8');
        const relativeName = path.relative(home, configPath);
        console.log(`✅ MCP configurado no Cline/Roo Code (~/${relativeName})!`);
      } catch (err) {
        console.warn(`❌ Falha ao configurar Cline/Roo Code (${configPath}): ${err.message}`);
      }
    }
  }
}

// --- CONFIGURAÇÃO CLAUDE CODE (~/.claude.json) ---
function setupClaudeCodeMcp(vaultRoot, command, args) {
  const home = os.homedir();
  const claudeJsonPath = path.join(home, '.claude.json');

  if (fs.existsSync(claudeJsonPath)) {
    try {
      const content = fs.readFileSync(claudeJsonPath, 'utf8');
      const config = JSON.parse(content) || {};
      if (!config.mcpServers) config.mcpServers = {};

      config.mcpServers['obsidian-rag'] = {
        command: command,
        args: args,
        env: getMcpEnv(vaultRoot),
        type: 'stdio'
      };

      fs.copyFileSync(claudeJsonPath, claudeJsonPath + '.bak');
      fs.writeFileSync(claudeJsonPath, JSON.stringify(config, null, 2), 'utf8');
      console.log(`✅ MCP configurado no Claude Code (~/.claude.json)!`);
    } catch (err) {
      console.warn(`❌ Falha ao configurar Claude Code: ${err.message}`);
    }
  }
}

// --- CONFIGURAÇÃO ANTIGRAVITY (MCP padrão do projeto) ---
function setupAntigravityMcp(vaultRoot, command, args) {
  const configPath = path.join(vaultRoot, '.agents', 'mcp_config.json');
  try {
    const configDir = path.dirname(configPath);
    fs.mkdirSync(configDir, { recursive: true });
    const config = fs.existsSync(configPath)
      ? JSON.parse(fs.readFileSync(configPath, 'utf8'))
      : { mcpServers: {} };
    if (!config.mcpServers || typeof config.mcpServers !== 'object') config.mcpServers = {};
    if (fs.existsSync(configPath)) fs.copyFileSync(configPath, `${configPath}.bak`);
    config.mcpServers['obsidian-rag'] = { command, args, env: getMcpEnv(vaultRoot) };
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8');
    console.log(`✅ MCP do Antigravity configurado para este projeto!`);
    console.log(`   Configuração: ${configPath}`);
  } catch (err) {
    console.warn(`❌ Falha ao configurar Antigravity: ${err.message}`);
  }
}

// Executar setups
console.log(`Configurando Claude Desktop...`);
setupClaudeDesktop(targetDir, mcpCommand, mcpArgs);

console.log(`\nConfigurando regras do Cursor (.cursorrules)...`);
setupCursorRules(targetDir);

console.log(`\nConfigurando diretrizes de linguagem (.agents/guidelines/)...`);
setupGuidelinesStructure(targetDir);

console.log(`\nConfigurando regras do GitHub Copilot/Codex (.github/copilot-instructions.md)...`);
setupCopilotInstructions(targetDir);

console.log(`\nConfigurando VS Code / OpenCode (Continue / Cline / Roo Code)...`);
setupVsCodeMcp(targetDir, mcpCommand, mcpArgs);

console.log(`\nConfigurando Antigravity 2.0 / Antigravity IDE...`);
setupAntigravityMcp(targetDir, mcpCommand, mcpArgs);

console.log(`\nConfigurando Claude Code...`);
setupClaudeCodeMcp(targetDir, mcpCommand, mcpArgs);

console.log(`\n======================================================`);
console.log(`Configuração Concluída com Sucesso!`);
console.log(`☁️ Para sincronizar este vault com o Google Drive (Rclone):`);
console.log(`   Rode: npx obsidian-rag-drive status`);
console.log(`======================================================`);

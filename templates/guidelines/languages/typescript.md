# Diretrizes de TypeScript

- Prefira tipos explícitos em APIs públicas e evite `any`; use `unknown` com validação quando o formato não for conhecido.
- Use `async`/`await` e defina limites de tempo para chamadas externas quando a biblioteca permitir.
- Valide dados externos em runtime; tipos estáticos não validam respostas de rede, arquivos ou entrada de usuário.
- Mantenha os módulos e exportações consistentes com os padrões existentes no projeto.
- Consulte a documentação da versão de TypeScript e das bibliotecas usadas antes de adotar APIs recentes.

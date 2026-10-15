# Diretrizes gerais de código

- Prefira soluções simples, legíveis e adequadas à stack do projeto.
- Separe regras de domínio de acesso a arquivos, rede, banco de dados e outros efeitos externos.
- Trate erros de forma explícita: propague falhas que o chamador precise tratar e registre contexto útil sem dados secretos.
- Valide entradas nas fronteiras do sistema e mantenha funções focadas em uma responsabilidade.
- Siga as convenções já adotadas no repositório e inclua testes para mudanças de comportamento.

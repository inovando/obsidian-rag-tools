# Regras de uso do MCP 2.0

Use estas regras para manter as consultas curtas, confiáveis e dentro do pedido.

1. Ao começar, use `obsidian_session_control` com `action: start`, modo `consult` ou `audit`, e uma frase de escopo. Leia a memória do projeto com `obsidian_manage_session_memory` e passe sempre o slug do projeto.
2. Para perguntas sobre o estado atual, use `obsidian_get_project_status`. Ele segue a nota indicada pela âncora do projeto e mostra a origem e a data. Essa data não prova que alguém revalidou o conteúdo.
3. Para pesquisar, use `obsidian_query_knowledge_base` com projeto e tag. A resposta padrão traz até três trechos curtos. Use `resultMode: metadata` quando só precisar escolher uma nota.
   Se todos os resultados mostrarem `Semantic Score: 0`, trate a busca como lexical; confira a disponibilidade do modelo/provedor de embeddings antes de confiar na recuperação semântica.
4. Para ler, escolha `outline`, uma seção ou um intervalo de linhas em `obsidian_read_note`. Leituras parciais omitem o frontmatter por padrão; passe `includeMetadata: true` se precisar dele. Se a seção não existir, use os títulos devolvidos no erro; nunca trate a nota inteira como se fosse a seção pedida.
5. Respostas extensas vêm em páginas. Continue com `obsidian_continue_response` e o cursor recebido. Isso recupera a resposta guardada e não executa a operação outra vez.
6. O orçamento padrão é 40 chamadas, até 6.000 caracteres por resposta e 30.000 caracteres de saída por sessão. Uma resposta pode ser limitada a partir de 768 caracteres para caber o envelope de paginação. Pare quando já houver evidência suficiente; não reinicie a sessão só para contornar o limite.
7. Os modos `consult` e `audit` são somente leitura, incluindo o índice. Para sincronizar o índice, escrever, mover, apagar ou alterar diretrizes/memória/perfis, peça autorização explícita ao usuário e só então use `obsidian_session_control` para entrar em `execute`, informando o escopo aprovado. Consulta não exige rodar testes ou gates. Testes e gates pertencem a tarefas autorizadas de execução.
8. Se a mesma reprodução falhar duas vezes, pare e informe os dois resultados e o bloqueio. Não amplie a tarefa por conta própria.
9. Não crie relatórios em arquivos sem pedido. O handoff de sessão exigido pelo projeto continua obrigatório e não é um relatório opcional.
10. Use `OBSIDIAN_MCP_PROFILE=full` somente quando a tarefa precisar de ferramentas fora do perfil inicial; reinicie o servidor depois de mudar o perfil. O perfil inicial mantém busca, leitura, status e orientação de sessão.
11. A telemetria por chamada fica desligada por padrão. Para ativá-la deliberadamente, defina `OBSIDIAN_MCP_TELEMETRY=1`; ela registra ferramenta, sessão, tamanho e estimativa, nunca o texto consultado.
12. O limite e a estimativa medem a resposta MCP. O cliente pode manter outros dados e instruções no contexto, então essa medida não prevê o consumo total da sessão.

Oriente o agente por tarefa: consulta = resposta direta com evidência; auditoria = comparação e achados; execução = mudança autorizada, verificação e handoff.

---
topic: Diretrizes e Padrões de Desenvolvimento & Arquitetura (EAI Framework)
tags:
  - proj-kanban
  - diretrizes
  - arquitetura
  - boas-praticas
  - code-review
  - clean-code
  - patterns
  - solid
  - edd
sources:
  - code-review:pr-11
  - github:jeanc-alves/eai-framework-autonomo-agent
verified_by_reviewer: true
last_updated: '2026-10-28T11:24:00.000Z'
token_density:
  line_count: 194
  character_count: 8819
---

# Diretrizes e Padrões de Desenvolvimento & Arquitetura — EAI Framework

> Este documento estabelece as diretrizes canônicas e obrigatórias de engenharia de software para todo o ciclo de vida do **EAI Framework**. Todos os agentes autônomos, desenvolvedores e revisores devem seguir rigorosamente estes padrões em novos desenvolvimentos e correções de código.

---

## 1. Injeção de Dependências via IoC Container (`@inject()`)

- **Regra:** É terminantemente proibido instanciar Controllers, UseCases, Services, Repositories ou Seeders com operador `new ClassName()` nos controllers ou camadas de aplicação.
- **Implementação:**
  - Utilize o decorator `@inject()` do `@adonisjs/core` no topo de toda classe controladora e de caso de uso.
  - Declare as dependências como argumentos tipados no `constructor`.
  - O container de IoC do AdonisJS 7 faz a resolução recursiva automática através do TypeScript reflection metadata (`design:paramtypes`).
- **Exemplo:**
  ```typescript
  import { inject } from '@adonisjs/core'
  import { ListBoardsUseCase } from '#use_cases/boards/list_boards_use_case'

  @inject()
  export default class BoardsController extends BaseController {
    constructor(protected listBoardsUseCase: ListBoardsUseCase) {
      super()
    }

    async index({ response }: HttpContext) {
      const result = await this.listBoardsUseCase.execute()
      return this.ok(response, result)
    }
  }
  ```

---

## 2. Strategy Pattern para Atualizações e Mutações

- **Regra:** Casos de uso de atualização (`Update...UseCase`) que manipulam múltiplos campos opcionais, regras condicionais ou campos computados devem obrigatoriamente implementar o **Strategy Pattern**.
- **Benefícios:**
  - Elimina blocos gigantescos de validação imperativa e atende ao Princípio do Aberto/Fechado (OCP).
  - Cada campo ou grupo coeso de mutação torna-se uma estratégia isolada e testável.
- **Estrutura:**
  - Uma interface de estratégia:
    ```typescript
    export interface FieldUpdateStrategy<TEntity, TInput> {
      canApply(input: TInput, meta?: Record<string, any>): boolean
      apply(entity: TEntity, input: TInput, meta?: Record<string, any>): void | Promise<void>
    }
    ```
  - Classes concretas de estratégia para cada campo ou comportamento (ex.: `TitleUpdateStrategy`, `WipLimitUpdateStrategy`, `ChecklistProgressStrategy`).
  - O caso de uso mantém o array de estratégias e as itera ordenadamente.

---

## 3. Banimento Absoluto de `else` / Guard Clauses & Early Returns

- **Regra:** É expressamente proibido o uso das palavras-chave `else` e `else if` no backend do projeto.
- **Implementação:**
  - Todo fluxo condicional deve ser resolvido através de **Guard Clauses** (cláusulas de guarda) no topo do método.
  - Retornos antecipados (`return;`, `return value;`) ou lançamentos de exceção (`throw new ResourceNotFoundException(...)`) devem ser utilizados para tratar casos atípicos, erros ou valores nulos.
- **Exemplo de conformidade:**
  ```typescript
  // CORRETO
  if (!entity) {
    throw new ResourceNotFoundException('Recurso não encontrado')
  }

  if (payload.status === 'done') {
    return this.finishTask(entity)
  }

  return this.updateDraft(entity)
  ```

---

## 4. Validadores Dedicados e Granulares (One-per-Action)

- **Regra:** Não são permitidos arquivos de validação monolíticos (ex.: `kanban.ts` concentrando dezenas de schemas).
- **Estrutura de Pastas:**
  - `app/validators/{entity}/{action}_{entity}_validator.ts`
  - Exemplos:
    - `app/validators/boards/create_board_validator.ts`
    - `app/validators/cards/update_card_validator.ts`
    - `app/validators/cards/move_card_validator.ts`
    - `app/validators/columns/delete_column_validator.ts`
- **Co-localização de Tipos:**
  - O arquivo deve exportar tanto o schema VineJS compilado quanto o DTO inferido via `Infer<typeof ...>`:
    ```typescript
    export const createCardValidator = vine.compile(...)
    export type CreateCardDTO = Infer<typeof createCardValidator>
    ```

---

## 5. UseCases Isolados e Thin Controllers

- **Regra:** Controllers HTTP devem ser puramente adaptadores de entrada/saída (Thin Controllers) e herdar de `BaseController`.
- **Papel do Controller:**
  1. Validar a entrada HTTP usando `request.validateUsing(validator)`.
  2. Encaminhar os dados limpos (DTO) para o UseCase correspondente.
  3. Retornar a resposta HTTP formatada usando os helpers semânticos do `BaseController` (`this.ok()`, `this.created()`, `this.noContent()`).
- **Papel do UseCase:**
  - Conter 100% da regra de negócio da aplicação.
  - Nunca receber o objeto `HttpContext`, `request` ou `response`.
  - Lançar exceções tipadas de domínio quando regras de negócio forem violadas.

---

## 6. Tratamento Centralizado de Exceções & Constantes HTTP

- **Regra 1 (Constantes):** Proibição total de "magic numbers" para status HTTP. Use sempre `HTTP_STATUS` definido em `app/constants/http_status.ts` (`HTTP_STATUS.OK`, `HTTP_STATUS.CREATED`, `HTTP_STATUS.NOT_FOUND`, etc.).
- **Regra 2 (Exceções de Domínio):** Erros de negócio devem lançar exceções herdadas de `Exception` do AdonisJS (ex.: `ResourceNotFoundException` com status 404, `BadRequestException` com status 400).
- **Regra 3 (Handler Global):** O `app/exceptions/handler.ts` captura erros e padroniza as respostas JSON:
  - **Ambiente de Desenvolvimento (`!app.inProduction`):**
    ```json
    {
      "status_code": 404,
      "error": {
        "message": "Quadro não encontrado",
        "stack": "..."
      }
    }
    ```
  - **Ambiente de Produção:**
    ```json
    {
      "status_code": 500,
      "error": {
        "message": "Erro interno do servidor"
      }
    }
    ```

---

## 7. Repository Pattern & Abstração do Lucid ORM

- **Regra:** Consultas complexas, paginações e mutações com múltiplos filtros devem residir em classes de repositório dedicadas (`app/repositories/`), separando a persistência SQL da regra de negócio dos UseCases.
- **Implementação:**
  - Definir classes de repositório decoradas com `@inject()` injetando `Database` do Lucid ORM.
  - Permitir a substituição do repositório por implementações *In-Memory* em testes unitários.
  - Utilizar **Query Scopes** nos modelos Lucid (`static active = scope(...)`) para reaproveitamento de restrições de busca.

---

## 8. Event-Driven Development (EDD) & Efeitos Colaterais Assíncronos

- **Regra:** Efeitos secundários (trilhas de auditoria em `task_events`, notificações, webhooks e disparo de agentes autônomos) devem ser desacoplados através do barramento de eventos do AdonisJS 7 (`emitter`).
- **Implementação:**
  - Declarar eventos tipados em `types/events.ts` ou criar classes de evento herdando de `BaseEvent` em `app/events/`.
  - Emitir eventos **após** o commit das transações principais:
    ```typescript
    await emitter.emit(new CardMovedEvent(card.id, sourceColId, targetColId))
    ```
  - Registrar listeners dedicados em `start/events.ts` com execução assíncrona não bloqueante:
    ```typescript
    emitter.listen(CardMovedEvent, [RecordAuditListener, NotifyAgentRunnerListener])
    ```

---

## 9. Referências de Padrões Compartilhados no Vault

Para aprofundamento técnico e detalhes de implementação de cada padrão no AdonisJS 7, consulte as notas canônicas:

- [Visão Geral de Clean Architecture](file:///home/jean/Projects/local_rag_obisidian_project/references/_shared/adonisjs7/shared-adonisjs7-clean-architecture-patterns.md)
- [Repository Pattern & Lucid ORM](file:///home/jean/Projects/local_rag_obisidian_project/references/_shared/adonisjs7/shared-adonisjs7-repository-pattern.md)
- [UseCase Pattern & Application Layer](file:///home/jean/Projects/local_rag_obisidian_project/references/_shared/adonisjs7/shared-adonisjs7-usecase-pattern.md)
- [Strategy Pattern & Polimorfismo](file:///home/jean/Projects/local_rag_obisidian_project/references/_shared/adonisjs7/shared-adonisjs7-strategy-pattern.md)
- [Event-Driven Development (EDD)](file:///home/jean/Projects/local_rag_obisidian_project/references/_shared/adonisjs7/shared-adonisjs7-event-driven-development.md)
- [SOLID Principles & Clean Code Standards](file:///home/jean/Projects/local_rag_obisidian_project/references/_shared/adonisjs7/shared-adonisjs7-solid-and-clean-code.md)
- [Setup, IoC & Dependency Injection](file:///home/jean/Projects/local_rag_obisidian_project/references/_shared/adonisjs7/shared-adonisjs7-setup-ioc-di.md)

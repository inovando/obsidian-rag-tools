---
topic: "AdonisJS 7 SOLID Principles & Clean Code Standards"
tags:
  - _shared/adonisjs7/solid
  - stack/adonisjs7
  - solid/principles
  - clean-code
  - sonarqube
sources:
  - "https://docs.adonisjs.com/guides/concepts/dependency_injection"
verified_by_reviewer: true
last_updated: "2026-10-28T11:23:30Z"
token_density:
  line_count: 171
  character_count: 6793
---

# AdonisJS 7 SOLID Principles & Clean Code Standards

## TL;DR / Summary
- **Objetivo**: Fornecer um guia canônico e prático de aplicação dos 5 princípios **SOLID** e padrões **Clean Code** no ecossistema moderno do **AdonisJS 7** (TypeScript ESM).
- **Diretrizes Não-Negociáveis**:
  - **Zero `else` / `else if`**: Fluxo condicional construído estritamente via *Guard Clauses* e saídas precoces (*Early Returns* ou *Throws*).
  - **Sem Magic Numbers**: Uso obrigatório de constantes semânticas (`HTTP_STATUS`).
  - **Inversão de Dependência**: Injeção via IoC container (`@inject()`), banindo instanciações com `new` nas camadas de aplicação.
  - **Exceções Tipadas**: Tratamento centralizado de erros via `HttpExceptionHandler`.

---

## 1. Os 5 Princípios SOLID no AdonisJS 7

### 1.1 Single Responsibility Principle (SRP)
> *"Uma classe deve ter um, e apenas um, motivo para mudar."*

- **Na Prática**:
  - **Controllers**: Apenas adaptam I/O HTTP (recebem request, chamam validador, delegam ao UseCase, retornam resposta).
  - **UseCases**: Uma classe por ação de negócio (`CreateCardUseCase`, `MoveCardUseCase`). Jamais crie classes utilitárias monolíticas com dezenas de métodos divergentes.
  - **Validadores**: Um arquivo por ação (`create_card_validator.ts`, `update_card_validator.ts`).
  - **Transformers**: Única responsabilidade de formatar e serializar entidades para a interface pública.

### 1.2 Open/Closed Principle (OCP)
> *"Entidades de software devem ser abertas para extensão, mas fechadas para modificação."*

- **Na Prática**:
  - Ao adicionar uma nova regra de negócio, novo campo computado ou novo canal de notificação, crie uma nova classe de estratégia ou novo event listener em vez de alterar use cases existentes com novas condicionais.
  - Utilização do **Strategy Pattern** para mutações e do **Event-Driven Development (EDD)** para reações a eventos.

### 1.3 Liskov Substitution Principle (LSP)
> *"Subclasses ou implementações devem ser substituíveis por seus tipos base sem alterar o comportamento correto do sistema."*

- **Na Prática**:
  - Qualquer implementação de repositório (ex.: `InMemoryTaskRepository` ou `PostgresTaskRepository`) que herda de `TaskRepositoryContract` deve poder ser passada para o UseCase sem que este falhe ou precise checar o tipo com `instanceof`.
  - Métodos de contratos nunca devem lançar exceções inesperadas para assinaturas comuns.

### 1.4 Interface Segregation Principle (ISP)
> *"Muitas interfaces específicas são melhores do que uma interface geral única."*

- **Na Prática**:
  - Em vez de um contrato monolítico `ICardRepository` com 50 métodos, segregar contratos menores e focados se os consumidores só precisam de um subconjunto: `CardReaderContract` (leitura) e `CardWriterContract` (escrita), ou DTOs granulares por operação.
  - Evitar vazar modelos Lucid ORM completos quando a camada de apresentação precisa apenas de campos específicos (usar DTOs tipados).

### 1.5 Dependency Inversion Principle (DIP)
> *"Módulos de alto nível não devem depender de módulos de baixo nível. Ambos devem depender de abstrações."*

- **Na Prática**:
  - O UseCase (alto nível) não deve instanciar `new PostgresDatabase()` ou `new StripeClient()` diretamente.
  - Ele recebe contratos injetados no construtor via `@inject()`, e o IoC container do AdonisJS resolve a implementação concreta registrada no Service Provider.

---

## 2. Clean Code: Diretrizes Mandatórias no AdonisJS 7

### 2.1 Política Zero `else` (Guard Clauses & Early Returns)

O aninhamento de blocos `if/else` e `else if` eleva a complexidade ciclomática, polui a leitura do código e gera bugs sutis. 

#### ❌ Anti-Pattern:
```typescript
// ❌ PÉSSIMO: Complexidade desnecessária com else
export class ProcessOrderUseCase {
  async execute(orderId: number) {
    const order = await Order.find(orderId)
    if (order) {
      if (order.status === 'pending') {
        // faz pagamento...
        return { success: true }
      } else {
        throw new BadRequestException('Pedido não está pendente')
      }
    } else {
      throw new ResourceNotFoundException('Pedido não encontrado')
    }
  }
}
```

#### ✅ Best Practice:
```typescript
// ✅ CORRETO: Guard clauses limpas e saídas antecipadas
export class ProcessOrderUseCase {
  async execute(orderId: number) {
    const order = await Order.find(orderId)
    if (!order) {
      throw new ResourceNotFoundException('Pedido não encontrado')
    }

    if (order.status !== 'pending') {
      throw new BadRequestException('Pedido não está pendente')
    }

    // Fluxo principal limpo e linear sem indentação
    await this.processPayment(order)
    return { success: true }
  }
}
```

---

### 2.2 Eliminação de Magic Numbers (Constantes Semânticas)

Nunca utilize números mágicos como `200`, `201`, `400`, `404`, `500` no código.

```typescript
// app/constants/http_status.ts
export const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  NO_CONTENT: 204,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  UNPROCESSABLE_ENTITY: 422,
  INTERNAL_SERVER_ERROR: 500,
} as const
```

---

### 2.3 Exceções de Domínio & Tratamento Centralizado

Exceções devem estender `Exception` do AdonisJS 7 com código de erro e status tipados:

```typescript
// app/exceptions/resource_not_found_exception.ts
import { Exception } from '@adonisjs/core/exceptions'
import { HTTP_STATUS } from '#constants/http_status'

export class ResourceNotFoundException extends Exception {
  static status = HTTP_STATUS.NOT_FOUND

  constructor(message: string = 'Recurso não encontrado') {
    super(message, { status: HTTP_STATUS.NOT_FOUND, code: 'E_RESOURCE_NOT_FOUND' })
  }
}
```

O manipulador global `app/exceptions/handler.ts` gerencia respostas para o cliente:
- Em **desenvolvimento**: inclui stack trace e metadados contextuais.
- Em **produção**: mascara detalhes internos em erros 500 e exibe mensagens sanitizadas.

---

### 2.4 Nomenclatura e Clareza Semântica
- UseCases: Sempre verbos de ação explícitos no presente (`CreateBoardUseCase`, `MoveCardUseCase`, `CalculateWipLimitUseCase`).
- DTOs: Sufixo explícito (`CreateBoardDTO`, `UpdateCardInput`, `MoveCardOutput`).
- Validators: `{action}_{entity}_validator.ts` exportando tanto a validação quanto o tipo inferido via `Infer<typeof ...>`.
- Booleanos: Prefixados com verbos de estado (`isActive`, `hasPermission`, `canApply`, `isCompleted`).

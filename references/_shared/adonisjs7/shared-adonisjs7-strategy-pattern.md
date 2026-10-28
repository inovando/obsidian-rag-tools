---
topic: "AdonisJS 7 Strategy Pattern & Polymorphic Business Logic"
tags:
  - _shared/adonisjs7/strategy
  - stack/adonisjs7
  - pattern/strategy
  - solid/ocp
sources:
  - "https://docs.adonisjs.com/guides/concepts/dependency_injection"
verified_by_reviewer: true
last_updated: "2026-10-28T11:22:30Z"
token_density:
  line_count: 179
  character_count: 5714
---

# AdonisJS 7 Strategy Pattern & Polymorphic Business Logic

## TL;DR / Summary
- **Objetivo**: O padrão **Strategy** define uma família de algoritmos ou comportamentos intercambiáveis, encapsulando cada um em uma classe própria e permitindo que o comportamento varie independentemente dos clientes que o utilizam.
- **Benefícios Imediatos**:
  - **Eliminação de `switch/case` e `if/else` encadeados**: Elimina complexidade ciclomática elevada.
  - **Princípio Aberto/Fechado (OCP)**: Novos comportamentos, provedores ou mutações de campos são adicionados criando uma nova classe de estratégia, sem alterar a classe orquestradora.
  - **Testabilidade Granular**: Cada estratégia pode ser testada isoladamente em testes unitários simples.

---

## 1. Cenário 1: Pipeline de Atualização Parcial de Entidades

Ao atualizar entidades ricas (como Cards ou Colunas de Kanban) onde múltiplos campos opcionais têm regras de validação, conversão ou efeitos colaterais distintos:

### Interface da Estratégia
```typescript
export interface FieldUpdateStrategy<TEntity, TInput> {
  canApply(input: TInput, meta?: Record<string, any>): boolean
  apply(entity: TEntity, input: TInput, meta?: Record<string, any>): void | Promise<void>
}
```

### Implementações Concretas
```typescript
class TitleUpdateStrategy implements FieldUpdateStrategy<KanbanColumn, UpdateColumnInput> {
  canApply(input: UpdateColumnInput): boolean {
    return input.title !== undefined
  }

  apply(column: KanbanColumn, input: UpdateColumnInput): void {
    column.title = input.title!
  }
}

class WipLimitUpdateStrategy implements FieldUpdateStrategy<KanbanColumn, UpdateColumnInput> {
  canApply(input: UpdateColumnInput): boolean {
    return input.wipLimit !== undefined
  }

  apply(column: KanbanColumn, input: UpdateColumnInput): void {
    column.wipLimit = input.wipLimit!
  }
}
```

### Orquestrador (UseCase)
```typescript
@inject()
export class UpdateColumnUseCase {
  private readonly strategies: FieldUpdateStrategy<KanbanColumn, UpdateColumnInput>[] = [
    new TitleUpdateStrategy(),
    new AccentColorUpdateStrategy(),
    new WipLimitUpdateStrategy(),
    new PositionUpdateStrategy(),
  ]

  async execute(input: UpdateColumnInput) {
    const column = await KanbanColumn.find(input.id)
    if (!column) {
      throw new ResourceNotFoundException('Coluna não encontrada')
    }

    // Aplicação desacoplada de estratégias
    for (const strategy of this.strategies) {
      if (strategy.canApply(input)) {
        await strategy.apply(column, input)
      }
    }

    await column.save()
    return { column: KanbanTransformer.transformColumn(column) }
  }
}
```

---

## 2. Cenário 2: Provedores Intercambiáveis (Ex: AI Model Providers)

Na integração com múltiplos modelos de IA (BYOS - Bring Your Own Sandbox):

```typescript
// app/contracts/ai_provider_strategy.ts
export interface AIProviderStrategy {
  readonly providerName: 'gemini' | 'claude' | 'ollama' | 'openai'
  generateResponse(prompt: string, options?: any): Promise<{ text: string; tokensUsed: number }>
}
```

### Estratégias Concretas
```typescript
// app/strategies/ai/gemini_ai_strategy.ts
export class GeminiAIStrategy implements AIProviderStrategy {
  readonly providerName = 'gemini' as const

  async generateResponse(prompt: string) {
    // Chamada oficial SDK Gemini
    return { text: 'Resposta Gemini', tokensUsed: 150 }
  }
}

// app/strategies/ai/claude_ai_strategy.ts
export class ClaudeAIStrategy implements AIProviderStrategy {
  readonly providerName = 'claude' as const

  async generateResponse(prompt: string) {
    // Chamada Anthropic SDK
    return { text: 'Resposta Claude', tokensUsed: 180 }
  }
}
```

### Registry / Factory com IoC Container do AdonisJS 7
```typescript
// app/services/ai_gateway_service.ts
import { inject } from '@adonisjs/core'
import { AIProviderStrategy } from '#contracts/ai_provider_strategy'
import { GeminiAIStrategy } from '#strategies/ai/gemini_ai_strategy'
import { ClaudeAIStrategy } from '#strategies/ai/claude_ai_strategy'

@inject()
export class AIGatewayService {
  private strategies = new Map<string, AIProviderStrategy>()

  constructor() {
    this.registerStrategy(new GeminiAIStrategy())
    this.registerStrategy(new ClaudeAIStrategy())
  }

  registerStrategy(strategy: AIProviderStrategy) {
    this.strategies.set(strategy.providerName, strategy)
  }

  getStrategy(provider: string): AIProviderStrategy {
    const strategy = this.strategies.get(provider)
    if (!strategy) {
      throw new BadRequestException(`Provedor de IA '${provider}' não suportado`)
    }
    return strategy
  }
}
```

---

## 3. DOs & DON'Ts

### ❌ Anti-Patterns:
- **Cadeias if/else gigantescas no UseCase**:
  ```typescript
  // ❌ PÉSSIMO: A cada novo campo ou provedor, a classe principal precisa ser editada
  if (provider === 'gemini') { ... }
  else if (provider === 'claude') { ... }
  else if (provider === 'ollama') { ... }
  ```
- **Estratégias Dependentes de Estado Compartilhado Mutável**:
  Uma estratégia deve ser *stateless* e receber os dados de execução por parâmetro no método `apply()`.

### ✅ Best Practices:
- Injetar dependências das estratégias concretas no construtor.
- Usar métodos de introspecção limpos como `canApply(input)` para que a classe consumidora não precise conhecer regras internas de cada estratégia.

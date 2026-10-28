---
topic: "AdonisJS 7 Clean Architecture & Modern Design Patterns Overview"
tags:
  - _shared/adonisjs7/architecture
  - stack/adonisjs7
  - architecture/clean-architecture
  - pattern/overview
sources:
  - "https://docs.adonisjs.com/guides/concepts/dependency_injection"
  - "https://docs.adonisjs.com/guides/digging_deeper/emitter"
  - "https://docs.adonisjs.com/guides/lucid/overview"
verified_by_reviewer: true
last_updated: "2026-10-28T11:20:00Z"
token_density:
  line_count: 82
  character_count: 5686
---

# AdonisJS 7 Clean Architecture & Modern Design Patterns Overview

## TL;DR / Summary
- **Objetivo**: Estruturar aplicações AdonisJS 7 corporativas e escaláveis utilizando os princípios da Clean Architecture (Arquitetura Limpa), separação em camadas puras e inversão de controle (IoC).
- **Pilares Centrais**:
  - **Controllers (Thin HTTP Adapters)**: Validam entrada (VineJS), invocam o UseCase via IoC `@inject()` e formatam a resposta HTTP usando helpers padronizados.
  - **UseCases (Application Layer)**: Orquestram regras de negócio puras, recebem DTOs tipados, desconhecem a camada HTTP/Inertia/CLI e emitem eventos.
  - **Repositories (Persistence Abstraction)**: Contratos de interface no domínio e implementações com Lucid ORM ou Query Builder na infraestrutura.
  - **Strategies (Behavioral Flexibility)**: Encapsulam algoritmos ou regras mutáveis respeitando o Princípio Aberto/Fechado (OCP).
  - **Event-Driven Development (EDD)**: Desacopla efeitos colaterais (auditoria, notificações, filas, acionamento de agentes IA) do fluxo transacional síncrono.
  - **SOLID & Clean Code**: Zero `else`, guard clauses estritas, exceções de domínio tipadas e eliminação de magic numbers.

---

## 1. Visão Geral da Arquitetura em Camadas (Hexagonal / Clean)

```
┌─────────────────────────────────────────────────────────────┐
│                      INTERFACE ADAPTERS                     │
│  HTTP Controllers / Inertia Pages / CLI Commands / MCP Hub  │
└──────────────────────────────┬──────────────────────────────┘
                               │ (DTOs validados na borda)
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                      APPLICATION LAYER                      │
│     UseCases (Single Action) + Field Update Strategies      │
└──────────────┬──────────────────────────────┬───────────────┘
               │                              │
               ▼ (Domain Interfaces)          ▼ (Events)
┌─────────────────────────────┐   ┌───────────────────────────┐
│        DOMAIN LAYER         │   │   EVENT-DRIVEN ADAPTERS   │
│  Entities / Contracts /     │   │  Emitter Listeners /      │
│  Domain Exceptions          │   │  Background Jobs / Queue  │
└──────────────▲──────────────┘   └───────────────────────────┘
               │ (Implements)
┌──────────────┴──────────────────────────────────────────────┐
│                    INFRASTRUCTURE LAYER                     │
│  Lucid Repositories / SQLite / Postgres / External APIs     │
└─────────────────────────────────────────────────────────────┘
```

---

## 2. Mapa de Responsabilidades por Camada

| Camada | Diretório | Papel | Depende de | NÃO pode conter |
| :--- | :--- | :--- | :--- | :--- |
| **Borda / HTTP** | `app/controllers/` | Receber request, acionar validador VineJS, chamar UseCase via `@inject()`, responder status HTTP semântico. | `HttpContext`, UseCases, Validators, DTOs. | Regras de negócio, queries Lucid (`User.query()`), queries raw SQL, `new UseCase()`. |
| **Aplicação** | `app/use_cases/` | Orquestrar lógica de caso de uso único (`execute(dto)`), transações, invocar repositórios e disparar eventos. | Repositories, Domain Models, Services, Emitter. | `HttpContext`, objetos `request`/`response`, códigos HTTP. |
| **Estratégias** | `app/strategies/` | Encapsular regras variáveis (mutações de campos, provedores de IA, cálculo de taxas). | Interfaces de estratégia, Modelos de domínio. | Lógica de roteamento ou I/O HTTP direto. |
| **Persistência** | `app/repositories/` | Abstrair consultas complexas, paginações e mutações no banco de dados via Lucid ORM. | Lucid Models, DB Connection, Query Scopes. | Regras de autorização de tela ou regras de negócio da aplicação. |
| **Eventos** | `app/events/`, `app/listeners/` | Reagir de forma reativa e assíncrona a mutações de estado sem acoplar a resposta primária. | Modelos, Mailers, Loggers, Filas. | Bloqueio do fluxo transacional crítico do usuário. |

---

## 3. Matriz de Padrões Aplicados

- **IoC Container & `@inject()`**: [shared-adonisjs7-setup-ioc-di.md](file:///home/jean/Projects/local_rag_obisidian_project/references/_shared/adonisjs7/shared-adonisjs7-setup-ioc-di.md)
- **Repository Pattern**: [shared-adonisjs7-repository-pattern.md](file:///home/jean/Projects/local_rag_obisidian_project/references/_shared/adonisjs7/shared-adonisjs7-repository-pattern.md)
- **UseCase Pattern**: [shared-adonisjs7-usecase-pattern.md](file:///home/jean/Projects/local_rag_obisidian_project/references/_shared/adonisjs7/shared-adonisjs7-usecase-pattern.md)
- **Strategy Pattern**: [shared-adonisjs7-strategy-pattern.md](file:///home/jean/Projects/local_rag_obisidian_project/references/_shared/adonisjs7/shared-adonisjs7-strategy-pattern.md)
- **Event-Driven Development**: [shared-adonisjs7-event-driven-development.md](file:///home/jean/Projects/local_rag_obisidian_project/references/_shared/adonisjs7/shared-adonisjs7-event-driven-development.md)
- **SOLID & Clean Code Guidelines**: [shared-adonisjs7-solid-and-clean-code.md](file:///home/jean/Projects/local_rag_obisidian_project/references/_shared/adonisjs7/shared-adonisjs7-solid-and-clean-code.md)

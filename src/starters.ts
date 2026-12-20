// Ready-made templates shown on the Templates page. They follow widely used
// formats and stay out of the saved data until someone uses or saves one.
import type { TaskDetail, Template } from "./operations.ts";

export const starterGroups = {
  Engineering: "Engenharia",
  Product: "Produto",
  Marketing: "Marketing",
  Operations: "Operação",
} as const;
export type StarterGroup = keyof typeof starterGroups;
export type Starter = Template & { group: StarterGroup; summary: string };
type Row = [title: string, description: string, priority?: string];

const base = (
  group: StarterGroup,
  id: string,
  icon: string,
  name: string,
  summary: string,
  description: string,
) => ({
  id,
  group,
  icon,
  name,
  summary,
  description: description.trim(),
  title: "",
  priority: "No priority",
  tasks: [] as string[],
});
type Base = Parameters<typeof base>;
const issue = (title: string, priority: string, ...rest: Base): Starter => ({
  ...base(...rest),
  kind: "Issue",
  title,
  priority,
});
const page = (...rest: Base): Starter => ({
  ...base(...rest),
  kind: "Document",
  title: rest[3],
});
const project = (steps: Record<string, Row[]>, ...rest: Base): Starter => {
  const details: TaskDetail[] = Object.entries(steps).flatMap(
    ([milestone, rows]) =>
      rows.map(([title, description, priority = "Medium"]) => ({
        title,
        description,
        priority,
        status: "Todo",
        milestone,
        after: [],
      })),
  );
  return {
    ...base(...rest),
    kind: "Project",
    title: rest[3],
    milestones: Object.keys(steps),
    tasks: details.map((d) => d.title),
    details,
  };
};

export const starters: Record<"en" | "pt", Starter[]> = {
  en: [
    issue(
      "Bug: ",
      "High",
      "Engineering",
      "bug",
      "🐛",
      "Bug report",
      "Steps, expected result and impact",
      `
## What happens
Describe the problem in one or two sentences.

## Steps to reproduce
1. Go to …
2. Click …
3. See …

## Expected result


## Environment
- Version:
- Browser or device:

## Impact
Who is affected, how often, and is there a workaround?

## Done when
- [ ] The cause is understood and fixed
- [ ] A test covers this case
- [ ] The fix was checked in the same environment`,
    ),
    issue(
      "",
      "Medium",
      "Engineering",
      "task",
      "🛠️",
      "Technical task",
      "Context, approach and checklist",
      `
## Context
Why this work is needed now.

## Approach


## Checklist
- [ ] Implementation
- [ ] Tests
- [ ] Documentation
- [ ] Monitoring or logs

## Risks and rollback
What could break, and how to undo it.`,
    ),
    issue(
      "Spike: ",
      "Medium",
      "Engineering",
      "spike",
      "🧪",
      "Research spike",
      "A question answered within a time limit",
      `
## Question
What do we need to learn?

## Time limit
Stop after __ days, even without a complete answer.

## Options to explore
-

## Result
- **Recommendation:**
- **Evidence:**
- **Next issues:**`,
    ),
    issue(
      "Incident: ",
      "Urgent",
      "Engineering",
      "incident",
      "🚨",
      "Incident",
      "Coordinate the response while it is happening",
      `
## Status
**Severity:** SEV-1 / SEV-2 / SEV-3
**Started at:**
**Lead:**

## Impact
What customers see.

## Response
- [ ] Confirm the impact and severity
- [ ] Choose one person to lead
- [ ] Tell customers and support
- [ ] Mitigate first, then find the cause
- [ ] Confirm recovery with data
- [ ] Schedule the postmortem

## Timeline
- 00:00 —`,
    ),
    page(
      "Engineering",
      "rfc",
      "📐",
      "Technical design (RFC)",
      "Propose a solution and collect feedback",
      `
**Author:**  · **Status:** Draft · **Decision by:**

## Summary
The proposal in one paragraph.

## Problem


## Goals and non-goals
**Goals**
-

**Non-goals**
-

## Proposal
Architecture, data model and interfaces.

## Alternatives considered
| Option | Pros | Cons |
| --- | --- | --- |
|  |  |  |

## Security and privacy


## Rollout
How it ships, how it is measured and how it is undone.

## Open questions
- `,
    ),
    page(
      "Engineering",
      "adr",
      "⚖️",
      "Decision record (ADR)",
      "One decision, its context and consequences",
      `
**Status:** Proposed · **Date:**  · **Deciders:**

## Context
The situation and the forces at play.

## Decision
We will …

## Consequences
**Easier**
-

**Harder**
-

## Alternatives
- `,
    ),
    page(
      "Engineering",
      "postmortem",
      "🔎",
      "Blameless postmortem",
      "Learn from an incident without blaming anyone",
      `
**Date:**  · **Duration:**  · **Severity:**

## Summary


## Impact
Customers, requests or revenue affected.

## Timeline
| Time | Event |
| --- | --- |
|  |  |

## Causes
Ask “why?” until the answer is about the system, not a person.

## What went well
-

## What to improve
-

## Actions
| Action | Owner | Due |
| --- | --- | --- |
|  |  |  |`,
    ),
    issue(
      "",
      "Medium",
      "Product",
      "story",
      "💡",
      "User story",
      "Who needs it, why, and when it is done",
      `
**As a** [type of user]
**I want** [action]
**So that** [benefit]

## Context
Evidence, requests or data behind this.

## Acceptance criteria
- [ ] Given … when … then …
- [ ] Given … when … then …

## Out of scope
-

## Design
Link to the design file.`,
    ),
    page(
      "Product",
      "prd",
      "🎯",
      "Product requirements (PRD)",
      "Problem, scope, requirements and success",
      `
**Owner:**  · **Status:** Draft · **Target:**

## Problem
Who has it, how often, and what they do today.

## Goal and success metrics
| Metric | Today | Target |
| --- | --- | --- |
|  |  |  |

## Users


## Requirements
**Must have**
- [ ]

**Should have**
- [ ]

**Will not have now**
-

## Experience
Main flow and designs.

## Risks and dependencies
-

## Launch
Rollout, support and communication.`,
    ),
    page(
      "Product",
      "okr",
      "📈",
      "Quarterly OKRs",
      "Objectives with measurable results",
      `
**Quarter:**  · **Team:**

## Objective 1
An inspiring, qualitative goal.

| Key result | Start | Target | Now |
| --- | --- | --- | --- |
|  |  |  |  |
|  |  |  |  |

**Initiatives**
-

## Objective 2

| Key result | Start | Target | Now |
| --- | --- | --- | --- |
|  |  |  |  |

## Check-ins
Every two weeks: confidence from 0 to 10, blockers and next step.`,
    ),
    project(
      {
        Discovery: [
          [
            "Interview five customers",
            "Listen for the problem, not for features. Record quotes.",
            "High",
          ],
          [
            "Write the product requirements",
            "Use the PRD template and get it approved.",
          ],
          [
            "Choose the success metrics",
            "Define today’s number and the target.",
          ],
        ],
        Build: [
          [
            "Design the main flow",
            "Include empty, loading and error states.",
            "High",
          ],
          [
            "Build the first usable version",
            "Keep to what the requirements call “must have”.",
            "High",
          ],
          ["Add analytics events", "Cover each success metric."],
          [
            "Test with a small group",
            "Collect feedback and fix what blocks people.",
          ],
        ],
        Launch: [
          [
            "Write the launch announcement",
            "Problem, solution, one image and one action.",
          ],
          [
            "Prepare support and help pages",
            "Cover the five most likely questions.",
          ],
          [
            "Release gradually",
            "Start small, watch errors, then open to everyone.",
            "High",
          ],
          [
            "Review results after two weeks",
            "Compare with the metrics and decide what is next.",
          ],
        ],
      },
      "Product",
      "launch",
      "🚀",
      "Product launch",
      "From discovery to results in three stages",
      `
## Goal
What changes for customers after this launch?

## Success
- Metric:
- Target:

## People
- Lead:
- Design:
- Engineering:
- Marketing:`,
    ),
    issue(
      "",
      "Medium",
      "Marketing",
      "content",
      "✍️",
      "Content piece",
      "Brief for a post, article or video",
      `
## Brief
- **Audience:**
- **Goal:**
- **Channel and format:**
- **Main message:**
- **Call to action:**

## Draft


## Before publishing
- [ ] Text reviewed
- [ ] Image or video ready
- [ ] Links tested
- [ ] Date scheduled

## Result
Reach, clicks and what we learned.`,
    ),
    project(
      {
        Plan: [
          [
            "Define audience, offer and goal",
            "One audience and one goal per campaign.",
            "High",
          ],
          ["Choose channels and budget", "Set the maximum cost per result."],
          [
            "Build the content calendar",
            "One row per piece, with owner and date.",
          ],
        ],
        Create: [
          ["Write the messages", "Two versions of each main message."],
          ["Create the visuals", "Export each channel’s format."],
          ["Build the landing page", "One message and one action.", "High"],
          ["Set up tracking", "Test each conversion before spending.", "High"],
        ],
        Run: [
          [
            "Start the campaign",
            "Check links and tracking in the first hour.",
            "High",
          ],
          [
            "Review results weekly",
            "Pause what is weak. Invest in what works.",
          ],
          ["Write the final report", "Cost, results and three lessons."],
        ],
      },
      "Marketing",
      "campaign",
      "📣",
      "Marketing campaign",
      "Plan, create, run and measure",
      `
## Goal


## Audience


## Budget and dates


## How we measure
Main metric and target.`,
    ),
    project(
      {
        Structure: [
          [
            "Define the goal and the audience",
            "What should a visitor do?",
            "High",
          ],
          ["Map the pages", "One purpose for each page."],
          [
            "Write the content",
            "Finish the text before the final design.",
            "High",
          ],
        ],
        Build: [
          ["Design the main page", "Start with the phone layout."],
          ["Build the pages", "Semantic, responsive and fast.", "High"],
          ["Connect forms", "Test delivery and the error message."],
        ],
        Publish: [
          [
            "Review SEO basics",
            "Titles, descriptions, sitemap and share image.",
          ],
          [
            "Check speed and accessibility",
            "Keyboard, contrast and a slow connection.",
          ],
          [
            "Set up domain, HTTPS and backup",
            "Keep the old version until the new one is confirmed.",
            "High",
          ],
          [
            "Publish and check",
            "Test forms and analytics on the live site.",
            "High",
          ],
        ],
      },
      "Marketing",
      "website",
      "🌐",
      "Website launch",
      "Content, build and a safe release",
      `
## Goal


## Pages


## References


## Access needed
Domain, hosting and analytics. Never write passwords here.`,
    ),
    page(
      "Operations",
      "meeting",
      "🗓️",
      "Meeting notes",
      "Agenda, decisions and next steps",
      `
**Date:**  · **People:**

## Agenda
1.

## Notes


## Decisions
-

## Next steps
- [ ] What — who — when`,
    ),
    page(
      "Operations",
      "retro",
      "🔄",
      "Retrospective",
      "What to start, stop and continue",
      `
**Period:**  · **People:**

## Last time’s actions
- [ ]

## Start
-

## Stop
-

## Continue
-

## Actions
Choose no more than three.
- [ ] What — who — when`,
    ),
    page(
      "Operations",
      "runbook",
      "📘",
      "Runbook",
      "Repeatable steps for a routine or emergency",
      `
**Owner:**  · **Last checked:**

## When to use this


## Before you start
- Access needed:
- People to notify:

## Steps
1.
2.

## How to check it worked


## How to undo it


## Who to call
- `,
    ),
    project(
      {
        Welcome: [
          [
            "Confirm scope, dates and contract",
            "Write down what is not included.",
            "High",
          ],
          [
            "Hold the kickoff meeting",
            "Goals, people, channel and frequency.",
            "High",
          ],
          [
            "Collect access and materials",
            "Use a password manager, never issue text.",
          ],
        ],
        "First delivery": [
          ["Agree on the plan", "Milestones the client can see."],
          ["Deliver a quick win", "Something useful within two weeks.", "High"],
          ["Hold the first review", "Ask what would make this a ten."],
        ],
        Routine: [
          ["Set the reporting rhythm", "Same day, same format."],
          ["Hold the 30-day check-in", "Results, worries and next steps."],
        ],
      },
      "Operations",
      "client",
      "🤝",
      "Client onboarding",
      "The first 30 days with a new client",
      `
## Client
- Contact:
- Goal:
- Start date:

## Agreements
Channel, reply time and meeting rhythm.`,
    ),
    project(
      {
        Prepare: [
          [
            "Write the role description",
            "Results expected in six months, not only tasks.",
            "High",
          ],
          [
            "Agree on the interview plan",
            "Same questions and criteria for everyone.",
          ],
          ["Publish the role", "Include salary range and process."],
        ],
        Select: [
          ["Screen applications", "Answer everyone."],
          ["Run the interviews", "Write notes before discussing.", "High"],
          ["Check references", "Ask for specific examples."],
        ],
        Welcome: [
          ["Make the offer", "Call first, then write.", "High"],
          [
            "Prepare the first week",
            "Access, equipment, a buddy and a first task.",
          ],
        ],
      },
      "Operations",
      "hiring",
      "👋",
      "Hiring",
      "A fair process from role to first week",
      `
## Role


## Why now


## Must have
-

## Process
Screening → interview → practical task → offer.`,
    ),
  ],
  pt: [
    issue(
      "Bug: ",
      "High",
      "Engineering",
      "bug",
      "🐛",
      "Relato de bug",
      "Passos, resultado esperado e impacto",
      `
## O que acontece
Descreva o problema em uma ou duas frases.

## Como reproduzir
1. Abra …
2. Clique em …
3. Veja …

## Resultado esperado


## Ambiente
- Versão:
- Navegador ou aparelho:

## Impacto
Quem é afetado, com que frequência, e existe um jeito de contornar?

## Pronto quando
- [ ] A causa foi entendida e corrigida
- [ ] Um teste cobre este caso
- [ ] A correção foi conferida no mesmo ambiente`,
    ),
    issue(
      "",
      "Medium",
      "Engineering",
      "task",
      "🛠️",
      "Tarefa técnica",
      "Contexto, solução e checklist",
      `
## Contexto
Por que este trabalho é necessário agora.

## Solução


## Checklist
- [ ] Implementação
- [ ] Testes
- [ ] Documentação
- [ ] Monitoramento ou logs

## Riscos e como desfazer
O que pode quebrar e como voltar atrás.`,
    ),
    issue(
      "Pesquisa: ",
      "Medium",
      "Engineering",
      "spike",
      "🧪",
      "Pesquisa técnica (spike)",
      "Uma pergunta respondida com prazo limitado",
      `
## Pergunta
O que precisamos descobrir?

## Limite de tempo
Parar depois de __ dias, mesmo sem resposta completa.

## Opções para avaliar
-

## Resultado
- **Recomendação:**
- **Evidências:**
- **Próximas tarefas:**`,
    ),
    issue(
      "Incidente: ",
      "Urgent",
      "Engineering",
      "incident",
      "🚨",
      "Incidente",
      "Organize a resposta enquanto acontece",
      `
## Situação
**Gravidade:** SEV-1 / SEV-2 / SEV-3
**Começou em:**
**Responsável:**

## Impacto
O que os clientes estão vendo.

## Resposta
- [ ] Confirmar o impacto e a gravidade
- [ ] Escolher uma pessoa para coordenar
- [ ] Avisar clientes e atendimento
- [ ] Reduzir o impacto primeiro, depois achar a causa
- [ ] Confirmar a recuperação com dados
- [ ] Marcar a análise pós-incidente

## Linha do tempo
- 00:00 —`,
    ),
    page(
      "Engineering",
      "rfc",
      "📐",
      "Proposta técnica (RFC)",
      "Proponha uma solução e receba opiniões",
      `
**Autor:**  · **Status:** Rascunho · **Decidir até:**

## Resumo
A proposta em um parágrafo.

## Problema


## Objetivos e limites
**Objetivos**
-

**Fora do escopo**
-

## Proposta
Arquitetura, dados e interfaces.

## Alternativas avaliadas
| Opção | Vantagens | Desvantagens |
| --- | --- | --- |
|  |  |  |

## Segurança e privacidade


## Lançamento
Como entra no ar, como será medido e como desfazer.

## Perguntas em aberto
- `,
    ),
    page(
      "Engineering",
      "adr",
      "⚖️",
      "Registro de decisão (ADR)",
      "Uma decisão, o contexto e as consequências",
      `
**Status:** Proposta · **Data:**  · **Quem decide:**

## Contexto
A situação e o que pesa na decisão.

## Decisão
Vamos …

## Consequências
**Fica mais fácil**
-

**Fica mais difícil**
-

## Alternativas
- `,
    ),
    page(
      "Engineering",
      "postmortem",
      "🔎",
      "Análise pós-incidente",
      "Aprenda com o incidente sem culpar ninguém",
      `
**Data:**  · **Duração:**  · **Gravidade:**

## Resumo


## Impacto
Clientes, pedidos ou receita afetados.

## Linha do tempo
| Hora | Acontecimento |
| --- | --- |
|  |  |

## Causas
Pergunte “por quê?” até a resposta ser sobre o sistema, não sobre uma pessoa.

## O que funcionou bem
-

## O que melhorar
-

## Ações
| Ação | Responsável | Prazo |
| --- | --- | --- |
|  |  |  |`,
    ),
    issue(
      "",
      "Medium",
      "Product",
      "story",
      "💡",
      "História de usuário",
      "Quem precisa, por quê e quando está pronto",
      `
**Como** [tipo de usuário]
**Quero** [ação]
**Para** [benefício]

## Contexto
Evidências, pedidos ou dados por trás disto.

## Critérios de aceite
- [ ] Dado … quando … então …
- [ ] Dado … quando … então …

## Fora do escopo
-

## Design
Link do arquivo de design.`,
    ),
    page(
      "Product",
      "prd",
      "🎯",
      "Requisitos de produto (PRD)",
      "Problema, escopo, requisitos e sucesso",
      `
**Responsável:**  · **Status:** Rascunho · **Previsão:**

## Problema
Quem tem, com que frequência, e o que faz hoje.

## Objetivo e métricas de sucesso
| Métrica | Hoje | Meta |
| --- | --- | --- |
|  |  |  |

## Usuários


## Requisitos
**Obrigatório**
- [ ]

**Desejável**
- [ ]

**Não entra agora**
-

## Experiência
Fluxo principal e telas.

## Riscos e dependências
-

## Lançamento
Liberação, atendimento e comunicação.`,
    ),
    page(
      "Product",
      "okr",
      "📈",
      "OKRs do trimestre",
      "Objetivos com resultados que dá para medir",
      `
**Trimestre:**  · **Equipe:**

## Objetivo 1
Uma meta inspiradora e qualitativa.

| Resultado-chave | Início | Meta | Agora |
| --- | --- | --- | --- |
|  |  |  |  |
|  |  |  |  |

**Iniciativas**
-

## Objetivo 2

| Resultado-chave | Início | Meta | Agora |
| --- | --- | --- | --- |
|  |  |  |  |

## Acompanhamento
A cada duas semanas: confiança de 0 a 10, impedimentos e próximo passo.`,
    ),
    project(
      {
        Descoberta: [
          [
            "Entrevistar cinco clientes",
            "Procure o problema, não funcionalidades. Anote frases.",
            "High",
          ],
          [
            "Escrever os requisitos do produto",
            "Use o modelo de PRD e peça aprovação.",
          ],
          [
            "Escolher as métricas de sucesso",
            "Defina o número de hoje e a meta.",
          ],
        ],
        Construção: [
          [
            "Desenhar o fluxo principal",
            "Inclua telas vazias, de carregamento e de erro.",
            "High",
          ],
          [
            "Construir a primeira versão utilizável",
            "Fique só no que é obrigatório.",
            "High",
          ],
          ["Adicionar eventos de análise", "Cubra cada métrica de sucesso."],
          [
            "Testar com um grupo pequeno",
            "Colete opiniões e corrija o que trava as pessoas.",
          ],
        ],
        Lançamento: [
          ["Escrever o anúncio", "Problema, solução, uma imagem e uma ação."],
          [
            "Preparar atendimento e ajuda",
            "Cubra as cinco dúvidas mais prováveis.",
          ],
          [
            "Liberar aos poucos",
            "Comece pequeno, observe erros e abra para todos.",
            "High",
          ],
          [
            "Avaliar resultados após duas semanas",
            "Compare com as métricas e decida o próximo passo.",
          ],
        ],
      },
      "Product",
      "launch",
      "🚀",
      "Lançamento de produto",
      "Da descoberta aos resultados em três etapas",
      `
## Objetivo
O que muda para os clientes depois deste lançamento?

## Sucesso
- Métrica:
- Meta:

## Pessoas
- Responsável:
- Design:
- Engenharia:
- Marketing:`,
    ),
    issue(
      "",
      "Medium",
      "Marketing",
      "content",
      "✍️",
      "Peça de conteúdo",
      "Briefing de post, artigo ou vídeo",
      `
## Briefing
- **Público:**
- **Objetivo:**
- **Canal e formato:**
- **Mensagem principal:**
- **Chamada para ação:**

## Rascunho


## Antes de publicar
- [ ] Texto revisado
- [ ] Imagem ou vídeo pronto
- [ ] Links testados
- [ ] Data agendada

## Resultado
Alcance, cliques e o que aprendemos.`,
    ),
    project(
      {
        Planejamento: [
          [
            "Definir público, oferta e objetivo",
            "Um público e um objetivo por campanha.",
            "High",
          ],
          ["Escolher canais e verba", "Defina o custo máximo por resultado."],
          [
            "Montar o calendário de conteúdo",
            "Uma linha por peça, com responsável e data.",
          ],
        ],
        Criação: [
          ["Escrever as mensagens", "Duas versões de cada mensagem principal."],
          ["Criar as artes", "Exporte no formato de cada canal."],
          ["Construir a página de destino", "Uma mensagem e uma ação.", "High"],
          [
            "Configurar a medição",
            "Teste cada conversão antes de gastar.",
            "High",
          ],
        ],
        Execução: [
          [
            "Iniciar a campanha",
            "Confira links e medição na primeira hora.",
            "High",
          ],
          [
            "Revisar resultados toda semana",
            "Pause o que está fraco. Invista no que funciona.",
          ],
          [
            "Escrever o relatório final",
            "Custo, resultados e três aprendizados.",
          ],
        ],
      },
      "Marketing",
      "campaign",
      "📣",
      "Campanha de marketing",
      "Planeje, crie, execute e meça",
      `
## Objetivo


## Público


## Verba e datas


## Como medir
Métrica principal e meta.`,
    ),
    project(
      {
        Estrutura: [
          [
            "Definir objetivo e público",
            "O que o visitante deve fazer?",
            "High",
          ],
          ["Mapear as páginas", "Um propósito para cada página."],
          [
            "Escrever o conteúdo",
            "Termine o texto antes do design final.",
            "High",
          ],
        ],
        Construção: [
          ["Desenhar a página principal", "Comece pelo celular."],
          [
            "Construir as páginas",
            "Semânticas, responsivas e rápidas.",
            "High",
          ],
          ["Conectar os formulários", "Teste o envio e a mensagem de erro."],
        ],
        Publicação: [
          [
            "Revisar o SEO básico",
            "Títulos, descrições, sitemap e imagem de compartilhamento.",
          ],
          [
            "Conferir velocidade e acessibilidade",
            "Teclado, contraste e internet lenta.",
          ],
          [
            "Configurar domínio, HTTPS e backup",
            "Guarde a versão antiga até confirmar a nova.",
            "High",
          ],
          [
            "Publicar e conferir",
            "Teste formulários e análises no site no ar.",
            "High",
          ],
        ],
      },
      "Marketing",
      "website",
      "🌐",
      "Lançamento de site",
      "Conteúdo, construção e publicação segura",
      `
## Objetivo


## Páginas


## Referências


## Acessos necessários
Domínio, hospedagem e análises. Nunca escreva senhas aqui.`,
    ),
    page(
      "Operations",
      "meeting",
      "🗓️",
      "Ata de reunião",
      "Pauta, decisões e próximos passos",
      `
**Data:**  · **Pessoas:**

## Pauta
1.

## Anotações


## Decisões
-

## Próximos passos
- [ ] O quê — quem — quando`,
    ),
    page(
      "Operations",
      "retro",
      "🔄",
      "Retrospectiva",
      "O que começar, parar e continuar",
      `
**Período:**  · **Pessoas:**

## Ações da última vez
- [ ]

## Começar
-

## Parar
-

## Continuar
-

## Ações
Escolha no máximo três.
- [ ] O quê — quem — quando`,
    ),
    page(
      "Operations",
      "runbook",
      "📘",
      "Passo a passo (runbook)",
      "Procedimento para rotina ou emergência",
      `
**Responsável:**  · **Última conferência:**

## Quando usar


## Antes de começar
- Acessos necessários:
- Quem avisar:

## Passos
1.
2.

## Como conferir se deu certo


## Como desfazer


## Quem chamar
- `,
    ),
    project(
      {
        "Boas-vindas": [
          [
            "Confirmar escopo, datas e contrato",
            "Registre também o que não está incluído.",
            "High",
          ],
          [
            "Fazer a reunião inicial",
            "Objetivos, pessoas, canal e frequência.",
            "High",
          ],
          [
            "Reunir acessos e materiais",
            "Use um gerenciador de senhas, nunca o texto da tarefa.",
          ],
        ],
        "Primeira entrega": [
          ["Combinar o plano", "Marcos que o cliente consegue acompanhar."],
          [
            "Entregar um ganho rápido",
            "Algo útil em até duas semanas.",
            "High",
          ],
          [
            "Fazer a primeira revisão",
            "Pergunte o que faria disto uma nota dez.",
          ],
        ],
        Rotina: [
          ["Definir o ritmo dos relatórios", "Mesmo dia, mesmo formato."],
          [
            "Fazer a conversa de 30 dias",
            "Resultados, preocupações e próximos passos.",
          ],
        ],
      },
      "Operations",
      "client",
      "🤝",
      "Entrada de cliente",
      "Os primeiros 30 dias com um cliente novo",
      `
## Cliente
- Contato:
- Objetivo:
- Data de início:

## Combinados
Canal, tempo de resposta e ritmo das reuniões.`,
    ),
    project(
      {
        Preparação: [
          [
            "Escrever a descrição da vaga",
            "Resultados esperados em seis meses, não só tarefas.",
            "High",
          ],
          [
            "Combinar o plano de entrevistas",
            "Mesmas perguntas e critérios para todos.",
          ],
          ["Publicar a vaga", "Inclua faixa salarial e etapas."],
        ],
        Seleção: [
          ["Avaliar as candidaturas", "Responda a todos."],
          ["Fazer as entrevistas", "Anote antes de discutir.", "High"],
          ["Conferir referências", "Peça exemplos específicos."],
        ],
        Chegada: [
          ["Fazer a proposta", "Ligue primeiro, depois escreva.", "High"],
          [
            "Preparar a primeira semana",
            "Acessos, equipamento, um parceiro e a primeira tarefa.",
          ],
        ],
      },
      "Operations",
      "hiring",
      "👋",
      "Contratação",
      "Processo justo, da vaga à primeira semana",
      `
## Vaga


## Por que agora


## Indispensável
-

## Processo
Triagem → entrevista → teste prático → proposta.`,
    ),
  ],
};

import type { MonthKey, VaultFoldersConfig } from "../types";
import { addMonths, getTodayIsoDate } from "./dates";

export const DEMO_TAG = "demo-coin-vault";

export interface GeneratedSampleFile {
  path: string;
  content: string;
}

function joinVaultPath(...parts: string[]): string {
  return parts
    .map((p) => p.replace(/\\/g, "/").replace(/^\/+|\/+$/g, ""))
    .filter(Boolean)
    .join("/");
}

/**
 * Generates a 100% generic, privacy-safe set of Markdown notes to test
 * every module of Coin Vault Hub without mixing with real user data.
 * Every note carries the `demo-coin-vault` tag for 1-click cleanup.
 */
export function buildGenericSampleFiles(
  folders: VaultFoldersConfig,
  baseMonth: MonthKey,
  primaryOwner = "Titular"
): GeneratedSampleFile[] {
  const today = getTodayIsoDate();
  const prev2 = addMonths(baseMonth, -2);
  const prev1 = addMonths(baseMonth, -1);
  const yearNum = Number(baseMonth.slice(0, 4)) || 2026;

  return [
    // Accounts
    {
      path: joinVaultPath(folders.accounts, "Demo Conta Digital.md"),
      content: `---
tipo: conta
nome: Conta Digital Roxo
instituicao: Nubank
tipo_conta: corrente
saldo_atual: 1850.40
incluir_no_total: true
cor: "#8A05BE"
ultima_atualizacao: ${today}
ativo: true
tags:
  - ${DEMO_TAG}
---

# Conta Digital Roxo (Demo)
`,
    },
    {
      path: joinVaultPath(folders.accounts, "Demo Conta Cooperativa.md"),
      content: `---
tipo: conta
nome: Conta Cooperativa
instituicao: Sicredi
tipo_conta: corrente
saldo_atual: 1240.00
incluir_no_total: true
cor: "#3FA110"
ultima_atualizacao: ${today}
ativo: true
tags:
  - ${DEMO_TAG}
---

# Conta Cooperativa (Demo)
`,
    },

    // Cards
    {
      path: joinVaultPath(folders.cards, "Demo Cartão Roxo.md"),
      content: `---
tipo: cartao
nome: Cartão Roxo
instituicao: Nubank
categoria_cartao: credito
limite_total: 4500.00
modo_limite: auto
limite_usado_manual: 0
dia_fechamento: 5
dia_vencimento: 12
cor: "#8A05BE"
ativo: true
tags:
  - ${DEMO_TAG}
---
`,
    },
    {
      path: joinVaultPath(folders.cards, "Demo Cartão Verde.md"),
      content: `---
tipo: cartao
nome: Cartão Verde
instituicao: Sicredi
categoria_cartao: credito
limite_total: 6000.00
modo_limite: auto
limite_usado_manual: 0
dia_fechamento: 20
dia_vencimento: 28
cor: "#3FA110"
ativo: true
tags:
  - ${DEMO_TAG}
---
`,
    },
    {
      path: joinVaultPath(folders.cards, "Demo Cartão Azul.md"),
      content: `---
tipo: cartao
nome: Cartão Azul
instituicao: Mercado Pago
categoria_cartao: credito
limite_total: 2800.00
modo_limite: auto
limite_usado_manual: 0
dia_fechamento: 10
dia_vencimento: 17
cor: "#009EE3"
ativo: true
tags:
  - ${DEMO_TAG}
---
`,
    },

    // Entries — Fixed, Subscriptions, HQs/Mangas, Installments, Third-party
    {
      path: joinVaultPath(folders.entries, "Fixas", "Demo Internet Fibra.md"),
      content: `---
tipo: lancamento
subtipo: fixa
nome: Internet Fibra 500Mb
valor_parcela: 119.90
total_parcelas: 0
inicio_cobranca: "${prev2}"
periodicidade: mensal
meio_pagamento: "Conta Digital Roxo"
dia_vencimento: 10
categoria: Moradia
responsavel: ${primaryOwner}
ativo: true
tags:
  - ${DEMO_TAG}
---
`,
    },
    {
      path: joinVaultPath(folders.entries, "Assinaturas", "Demo Streaming Música.md"),
      content: `---
tipo: lancamento
subtipo: assinatura
nome: Streaming de Música
valor_parcela: 21.90
total_parcelas: 0
inicio_cobranca: "${prev2}"
periodicidade: mensal
meio_pagamento: "[[Demo Cartão Roxo|Cartão Roxo]]"
categoria: Assinaturas
responsavel: ${primaryOwner}
ativo: true
tags:
  - ${DEMO_TAG}
---
`,
    },
    {
      path: joinVaultPath(folders.entries, "Assinaturas", "Demo Streaming Vídeo Compartilhado.md"),
      content: `---
tipo: lancamento
subtipo: assinatura
nome: Streaming Vídeo Família
valor_parcela: 44.00
total_parcelas: 0
inicio_cobranca: "${prev2}"
periodicidade: mensal
meio_pagamento: "[[Demo Cartão Roxo|Cartão Roxo]]"
categoria: Assinaturas
responsavel: Compartilhado
divisao:
  ${primaryOwner}: 0.5
  Familiar A: 0.5
ativo: true
tags:
  - ${DEMO_TAG}
---
`,
    },
    {
      path: joinVaultPath(folders.entries, "HQs e Mangás", "Demo Coleção HQ Mensal.md"),
      content: `---
tipo: lancamento
subtipo: hq_manga
nome: Coleção Heróis Mensal
valor_parcela: 42.90
total_parcelas: 0
inicio_cobranca: "${prev2}"
periodicidade: mensal
meio_pagamento: "[[Demo Cartão Azul|Cartão Azul]]"
categoria: HQs & Mangás
editora: Editora Exemplo
responsavel: ${primaryOwner}
ativo: true
tags:
  - ${DEMO_TAG}
---
`,
    },
    {
      path: joinVaultPath(folders.entries, "HQs e Mangás", "Demo Mangá Bimestral.md"),
      content: `---
tipo: lancamento
subtipo: hq_manga
nome: Mangá Edição Especial (Bimestral)
valor_parcela: 64.90
total_parcelas: 0
inicio_cobranca: "${baseMonth}"
periodicidade: bimestral
meio_pagamento: "[[Demo Cartão Azul|Cartão Azul]]"
categoria: HQs & Mangás
editora: Editora Exemplo
responsavel: ${primaryOwner}
ativo: true
tags:
  - ${DEMO_TAG}
---
`,
    },
    {
      path: joinVaultPath(folders.entries, "Parcelamentos", "Demo Monitor 27.md"),
      content: `---
tipo: lancamento
subtipo: parcelado
nome: Monitor IPS 27" 144Hz
valor_parcela: 219.90
total_parcelas: 6
inicio_cobranca: "${prev2}"
parcelas_antecipadas: 0
periodicidade: mensal
meio_pagamento: "[[Demo Cartão Roxo|Cartão Roxo]]"
categoria: Tecnologia
responsavel: ${primaryOwner}
loja: Loja Tech Exemplo
url: "https://example.com/monitor-27"
imagem: ""
ativo: true
tags:
  - ${DEMO_TAG}
---
`,
    },
    {
      path: joinVaultPath(folders.entries, "Parcelamentos", "Demo Compra Familiar A.md"),
      content: `---
tipo: lancamento
subtipo: parcelado
nome: Farmácia / Consulta (Familiar A)
valor_parcela: 150.00
total_parcelas: 4
inicio_cobranca: "${prev1}"
parcelas_antecipadas: 0
periodicidade: mensal
meio_pagamento: "[[Demo Cartão Verde|Cartão Verde]]"
categoria: Saúde
responsavel: Familiar A
ativo: true
tags:
  - ${DEMO_TAG}
---
`,
    },
    {
      path: joinVaultPath(folders.entries, "Parcelamentos", "Demo Compra Familiar B.md"),
      content: `---
tipo: lancamento
subtipo: parcelado
nome: Supermercado Parcelado (Familiar B)
valor_parcela: 195.00
total_parcelas: 3
inicio_cobranca: "${baseMonth}"
parcelas_antecipadas: 0
periodicidade: mensal
meio_pagamento: "[[Demo Cartão Verde|Cartão Verde]]"
categoria: Mercado
responsavel: Familiar B
ativo: true
tags:
  - ${DEMO_TAG}
---
`,
    },

    // Monthly Close
    {
      path: joinVaultPath(folders.closes, `${baseMonth}.md`),
      content: `---
tipo: fechamento
mes: "${baseMonth}"
salario_liquido: 3800.00
rendas_extras: []
pagos:
  - "Internet Fibra 500Mb"
ajustes_fatura:
  Cartão Roxo: 45.50
terceiros_acertados: []
saldos_fechamento:
  Conta Digital Roxo: 1850.40
  Conta Cooperativa: 1240.00
ultima_revisao: ${today}
tags:
  - ${DEMO_TAG}
---

# Fechamento ${baseMonth} (Demo)
`,
    },

    // Goals
    {
      path: joinVaultPath(folders.goals, "Demo Reserva de Emergência.md"),
      content: `---
tipo: caixinha
nome: Reserva de Emergência
meta: 12000.00
saldo_atual: 4200.00
aporte_mensal: 350.00
instituicao: Conta Digital Roxo
rendimento_anual_pct: 10.5
status: ativa
projeto_vinculado: ""
cor: "#10B981"
tags:
  - ${DEMO_TAG}
---
`,
    },
    {
      path: joinVaultPath(folders.goals, "Demo Upgrade Setup.md"),
      content: `---
tipo: caixinha
nome: Upgrade do PC
meta: 5500.00
saldo_atual: 1650.00
aporte_mensal: 300.00
instituicao: Conta Cooperativa
status: ativa
projeto_vinculado: PC Novo
cor: "#3B82F6"
tags:
  - ${DEMO_TAG}
---
`,
    },

    // Wishlist, Project Items & Achieved
    {
      path: joinVaultPath(folders.wish, "Demo Headset Sem Fio.md"),
      content: `---
tipo: wish
subtipo: desejo
nome: Headset Wireless ANC
categoria: Periféricos
prioridade: media
preco_estimado: 489.90
preco_pago: 0
loja: Loja Tech Exemplo
url: "https://example.com/headset-anc"
imagem: ""
status: desejo
tags:
  - ${DEMO_TAG}
---
`,
    },
    {
      path: joinVaultPath(folders.wish, "Demo Projeto PC - GPU.md"),
      content: `---
tipo: wish
subtipo: projeto_item
nome: Placa de Vídeo Mid-Range 12GB
projeto: PC Novo
categoria: Hardware
prioridade: alta
preco_estimado: 3200.00
preco_pago: 0
epoca_ideal: "Black Friday ${yearNum + 1}"
loja: Loja Hardware Exemplo
url: "https://example.com/gpu-12gb"
imagem: ""
status: planejado
tags:
  - ${DEMO_TAG}
---
`,
    },
    {
      path: joinVaultPath(folders.wish, "Demo Projeto PC - SSD.md"),
      content: `---
tipo: wish
subtipo: projeto_item
nome: SSD NVMe 2TB PCIe 4.0
projeto: PC Novo
categoria: Hardware
prioridade: media
preco_estimado: 750.00
preco_pago: 0
epoca_ideal: "Promoção Q2 ${yearNum + 1}"
loja: Loja Hardware Exemplo
url: "https://example.com/ssd-2tb"
imagem: ""
status: pesquisando
tags:
  - ${DEMO_TAG}
---
`,
    },
    {
      path: joinVaultPath(folders.wish, "Demo Conquista Cadeira.md"),
      content: `---
tipo: wish
subtipo: conquista
nome: Cadeira Ergonômica Mesh
categoria: Escritório
prioridade: alta
preco_estimado: 1350.00
preco_pago: 1199.00
loja: Loja Escritório Exemplo
url: "https://example.com/cadeira-ergonomica"
imagem: ""
status: conquistado
ano_conquista: ${yearNum - 1}
data_compra: "${yearNum - 1}-11-24"
tags:
  - ${DEMO_TAG}
---
`,
    },
  ];
}

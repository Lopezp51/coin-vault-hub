import type { ResolvedLanguage, VaultFoldersConfig } from "../types";

export interface GeneratedBaseFile {
  filename: string;
  content: string;
}

function escapeFolderForFilter(folder: string): string {
  return folder.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "").replace(/"/g, '\\"');
}

/**
 * Generates valid Obsidian Bases (.base) YAML views matching the user's
 * configured folders and the exact Obsidian Bases schema.
 */
export function buildObsidianBaseFiles(
  folders: VaultFoldersConfig,
  lang: ResolvedLanguage = "pt-BR"
): GeneratedBaseFile[] {
  const fCards = escapeFolderForFilter(folders.cards);
  const fEntries = escapeFolderForFilter(folders.entries);
  const fGoals = escapeFolderForFilter(folders.goals);
  const fWish = escapeFolderForFilter(folders.wish);
  const fCloses = escapeFolderForFilter(folders.closes);

  const isPt = lang === "pt-BR";

  const cardsBase = `filters:
  and:
    - file.inFolder("${fCards}")
    - 'file.ext == "md"'

formulas:
  disponivel: 'if(limite_total, limite_total - if(limite_usado_manual, limite_usado_manual, 0), 0)'
  uso_pct: 'if(limite_total && limite_total > 0, ((if(limite_usado_manual, limite_usado_manual, 0) / limite_total) * 100).round(1).toString() + "%", "0%")'

properties:
  note.instituicao:
    displayName: "${isPt ? "Instituição" : "Institution"}"
  note.limite_total:
    displayName: "${isPt ? "Limite Total" : "Credit Limit"}"
  note.limite_usado_manual:
    displayName: "${isPt ? "Usado (Manual)" : "Used (Manual)"}"
  note.modo_limite:
    displayName: "${isPt ? "Modo" : "Mode"}"
  note.dia_fechamento:
    displayName: "${isPt ? "Fechamento" : "Closing Day"}"
  note.dia_vencimento:
    displayName: "${isPt ? "Vencimento" : "Due Day"}"
  formula.disponivel:
    displayName: "${isPt ? "Disponível (est.)" : "Available (est.)"}"
  formula.uso_pct:
    displayName: "${isPt ? "Uso %" : "Usage %"}"

views:
  - type: table
    name: "${isPt ? "Cartões & Limites" : "Cards & Limits"}"
    sort:
      - property: limite_total
        direction: DESC
    order:
      - file.name
      - instituicao
      - limite_total
      - modo_limite
      - dia_fechamento
      - dia_vencimento
      - formula.disponivel
      - formula.uso_pct
    summaries:
      limite_total: Sum
      formula.disponivel: Sum
`;

  const entriesBase = `filters:
  and:
    - file.inFolder("${fEntries}")
    - 'file.ext == "md"'

formulas:
  total_contrato: 'if(valor_parcela && total_parcelas && total_parcelas > 0, (valor_parcela * total_parcelas).round(2), valor_parcela)'
  status_label: 'if(ativo == false, "⏸️ ${isPt ? "Pausado" : "Paused"}", "✅ ${isPt ? "Ativo" : "Active"}")'

properties:
  note.subtipo:
    displayName: "${isPt ? "Tipo" : "Type"}"
  note.valor_parcela:
    displayName: "${isPt ? "Valor / Parcela" : "Installment"}"
  note.total_parcelas:
    displayName: "${isPt ? "Parcelas" : "Total Inst."}"
  note.inicio_cobranca:
    displayName: "${isPt ? "Início" : "Start"}"
  note.meio_pagamento:
    displayName: "${isPt ? "Cartão / Conta" : "Payment Method"}"
  note.responsavel:
    displayName: "${isPt ? "Responsável" : "Owner"}"
  note.categoria:
    displayName: "${isPt ? "Categoria" : "Category"}"
  note.taxa_juros_mensal:
    displayName: "${isPt ? "Juros % a.m." : "Rate %/mo"}"
  formula.total_contrato:
    displayName: "${isPt ? "Total Contrato" : "Contract Total"}"
  formula.status_label:
    displayName: "Status"

views:
  - type: table
    name: "${isPt ? "Todos os Lançamentos" : "All Entries"}"
    groupBy:
      property: subtipo
      direction: ASC
    sort:
      - property: valor_parcela
        direction: DESC
    order:
      - file.name
      - subtipo
      - valor_parcela
      - total_parcelas
      - inicio_cobranca
      - meio_pagamento
      - responsavel
      - categoria
      - formula.status_label
    summaries:
      valor_parcela: Sum

  - type: table
    name: "${isPt ? "Parcelamentos & Empréstimos" : "Installments & Loans"}"
    filters:
      or:
        - 'subtipo == "parcelado"'
        - 'subtipo == "emprestimo"'
    groupBy:
      property: meio_pagamento
      direction: ASC
    sort:
      - property: valor_parcela
        direction: DESC
    order:
      - file.name
      - valor_parcela
      - total_parcelas
      - inicio_cobranca
      - taxa_juros_mensal
      - responsavel
      - formula.total_contrato
    summaries:
      valor_parcela: Sum
      formula.total_contrato: Sum

  - type: table
    name: "${isPt ? "Assinaturas & HQs" : "Subscriptions & Comics"}"
    filters:
      or:
        - 'subtipo == "assinatura"'
        - 'subtipo == "hq_manga"'
    sort:
      - property: valor_parcela
        direction: DESC
    order:
      - file.name
      - subtipo
      - valor_parcela
      - periodicidade
      - total_parcelas
      - meio_pagamento
      - editora
    summaries:
      valor_parcela: Sum
`;

  const goalsBase = `filters:
  and:
    - file.inFolder("${fGoals}")
    - 'file.ext == "md"'

formulas:
  progresso_pct: 'if(meta && meta > 0, ((if(saldo_atual, saldo_atual, 0) / meta) * 100).round(1).toString() + "%", "0%")'
  falta: 'if(meta, if(meta - if(saldo_atual, saldo_atual, 0) > 0, (meta - if(saldo_atual, saldo_atual, 0)).round(2), 0), 0)'

properties:
  note.meta:
    displayName: "${isPt ? "Meta" : "Target"}"
  note.saldo_atual:
    displayName: "${isPt ? "Saldo Atual" : "Current Balance"}"
  note.aporte_mensal:
    displayName: "${isPt ? "Aporte Mensal" : "Monthly Deposit"}"
  note.instituicao:
    displayName: "${isPt ? "Instituição" : "Institution"}"
  note.status:
    displayName: "Status"
  note.projeto_vinculado:
    displayName: "${isPt ? "Projeto" : "Linked Project"}"
  formula.progresso_pct:
    displayName: "${isPt ? "Progresso" : "Progress"}"
  formula.falta:
    displayName: "${isPt ? "Falta" : "Remaining"}"

views:
  - type: table
    name: "${isPt ? "Caixinhas & Metas" : "Savings Goals"}"
    sort:
      - property: saldo_atual
        direction: DESC
    order:
      - file.name
      - saldo_atual
      - meta
      - formula.progresso_pct
      - formula.falta
      - aporte_mensal
      - instituicao
      - status
    summaries:
      saldo_atual: Sum
      meta: Sum
      aporte_mensal: Sum
`;

  const wishBase = `filters:
  and:
    - file.inFolder("${fWish}")
    - 'file.ext == "md"'

formulas:
  valor_exibido: 'if(status == "conquistado" && preco_pago && preco_pago > 0, preco_pago, if(preco_estimado, preco_estimado, 0))'
  prioridade_badge: 'if(prioridade == "alta", "🔴 ${isPt ? "Alta" : "High"}", if(prioridade == "media", "🟡 ${isPt ? "Média" : "Medium"}", "🟢 ${isPt ? "Baixa" : "Low"}"))'

properties:
  note.categoria:
    displayName: "${isPt ? "Categoria" : "Category"}"
  note.projeto:
    displayName: "${isPt ? "Projeto" : "Project"}"
  note.preco_estimado:
    displayName: "${isPt ? "Preço Estimado" : "Est. Price"}"
  note.preco_pago:
    displayName: "${isPt ? "Valor Pago" : "Paid"}"
  note.loja:
    displayName: "${isPt ? "Loja" : "Store"}"
  note.epoca_ideal:
    displayName: "${isPt ? "Época Ideal" : "Ideal Timing"}"
  note.status:
    displayName: "Status"
  note.ano_conquista:
    displayName: "${isPt ? "Ano" : "Year"}"
  formula.prioridade_badge:
    displayName: "${isPt ? "Prioridade" : "Priority"}"
  formula.valor_exibido:
    displayName: "${isPt ? "Valor" : "Price"}"

views:
  - type: cards
    name: "${isPt ? "Wishlist Visual" : "Visual Wishlist"}"
    filters:
      not:
        - 'status == "conquistado"'
    sort:
      - property: preco_estimado
        direction: ASC
    order:
      - imagem
      - file.name
      - formula.prioridade_badge
      - preco_estimado
      - loja
      - epoca_ideal

  - type: table
    name: "${isPt ? "Projetos de Compra" : "Purchase Projects"}"
    filters:
      and:
        - 'projeto != ""'
    groupBy:
      property: projeto
      direction: ASC
    order:
      - file.name
      - status
      - preco_estimado
      - preco_pago
      - epoca_ideal
      - loja
    summaries:
      preco_estimado: Sum
      preco_pago: Sum

  - type: table
    name: "${isPt ? "Conquistas por Ano" : "Achievements by Year"}"
    filters:
      and:
        - 'status == "conquistado"'
    groupBy:
      property: ano_conquista
      direction: DESC
    sort:
      - property: data_compra
        direction: DESC
    order:
      - file.name
      - categoria
      - preco_pago
      - loja
      - data_compra
    summaries:
      preco_pago: Sum

  - type: kanban
    name: "${isPt ? "Kanban de Compras" : "Shopping Kanban"}"
    groupBy:
      property: note.status
      direction: ASC
    groupOrder:
      - desejo
      - pesquisando
      - planejado
      - conquistado
    order:
      - file.name
      - preco_estimado
      - loja
`;

  const closesBase = `filters:
  and:
    - file.inFolder("${fCloses}")
    - 'file.ext == "md"'

properties:
  note.mes:
    displayName: "${isPt ? "Mês" : "Month"}"
  note.salario_liquido:
    displayName: "${isPt ? "Salário Líquido" : "Net Salary"}"
  note.ultima_revisao:
    displayName: "${isPt ? "Última Revisão" : "Last Review"}"

views:
  - type: table
    name: "${isPt ? "Histórico de Fechamentos" : "Monthly Closes History"}"
    sort:
      - property: mes
        direction: DESC
    order:
      - file.name
      - mes
      - salario_liquido
      - ultima_revisao
    summaries:
      salario_liquido: Average
`;

  return [
    {
      filename: isPt ? "Cartões e Limites.base" : "Cards and Limits.base",
      content: cardsBase,
    },
    {
      filename: isPt ? "Lançamentos.base" : "Entries.base",
      content: entriesBase,
    },
    {
      filename: isPt ? "Caixinhas.base" : "Savings Goals.base",
      content: goalsBase,
    },
    {
      filename: isPt ? "Wishlist e Projetos.base" : "Wishlist and Projects.base",
      content: wishBase,
    },
    {
      filename: isPt ? "Fechamentos.base" : "Monthly Closes.base",
      content: closesBase,
    },
  ];
}

// Monta os lançamentos de uma compra/entrada, gerando as parcelas quando é parcelada.
import { addMonths } from 'date-fns'
import type { Lancamento, Metodo, Tipo } from '@/db/tipos'
import { deISO, paraISO, type DataISO } from './datas'

/** O que o formulário preenche. `valor` é o total da compra; `parcelas` = 1 é à vista. */
export interface DadosLancamento {
  tipo: Tipo
  metodo: Metodo
  valor: number
  descricao: string
  categoriaId: string
  dataCompra: DataISO
  cartaoId?: string
  contaId?: string
  parcelas: number
  observacao: string
  tags: string[]
  /**
   * Conta dividida com amigos: quanto do total é seu (centavos). Ausente = sem divisão.
   * Só a sua parte conta no planejamento; a dos amigos fica fora (eles te devolvem).
   */
  minhaParte?: number
  /** Categoria da parte dos amigos (normalmente "Reembolsáveis"). */
  categoriaAmigos?: string
}

export const MAX_PARCELAS = 24

/** Divide o total em parcelas de centavos inteiros; a sobra fica na primeira (como nos bancos). */
export function dividirEmParcelas(total: number, quantidade: number): number[] {
  const n = Math.max(1, Math.trunc(quantidade))
  const base = Math.floor(total / n)
  const sobra = total - base * n
  return Array.from({ length: n }, (_, i) => base + (i === 0 ? sobra : 0))
}

/** Data da parcela (indice 0 = primeira = data da compra). 31/01 + 1 mês → 28/02. */
export function dataDaParcela(dataCompra: DataISO, indice: number): DataISO {
  return paraISO(addMonths(deISO(dataCompra), indice))
}

export interface Reaproveitar {
  id?: string
  grupoParcelasId?: string
  divisaoId?: string
  criadoEm: number
}

/** Uma parte da compra (ou a compra inteira): uma linha por parcela no crédito. */
function gerarParte(dados: DadosLancamento, novoId: () => string, criadoEm: number, id?: string, grupoParcelasId?: string): Lancamento[] {
  const credito = dados.metodo === 'credito'
  const quantidade = credito ? Math.min(MAX_PARCELAS, Math.max(1, dados.parcelas)) : 1
  const valores = dividirEmParcelas(dados.valor, quantidade)
  const grupo = quantidade > 1 ? (grupoParcelasId ?? novoId()) : undefined
  const observacao = dados.observacao.trim()

  return valores.map((valor, i) => ({
    id: i === 0 && id ? id : novoId(),
    tipo: credito ? 'despesa' : dados.tipo,
    metodo: dados.metodo,
    valor,
    descricao: dados.descricao.trim(),
    categoriaId: dados.categoriaId,
    data: dataDaParcela(dados.dataCompra, i),
    dataCompra: dados.dataCompra,
    ...(credito ? { cartaoId: dados.cartaoId } : { contaId: dados.contaId }),
    ...(grupo ? { parcela: { numero: i + 1, total: quantidade }, grupoParcelasId: grupo } : {}),
    ...(observacao ? { observacao } : {}),
    tags: dados.tags,
    criadoEm,
  }))
}

/** A compra está dividida com amigos (só vale para gastos, e a sua parte é menor que o total). */
export function ehDivisao(dados: Pick<DadosLancamento, 'tipo' | 'metodo' | 'valor' | 'minhaParte'>): boolean {
  const gasto = dados.metodo === 'credito' || dados.tipo === 'despesa'
  return gasto && dados.minhaParte !== undefined && dados.minhaParte >= 0 && dados.minhaParte < dados.valor
}

/**
 * Lançamentos a gravar. Só o crédito parcela; nas outras formas de pagamento `parcelas` é ignorado.
 * Compra dividida com amigos vira duas partes ligadas por `divisaoId`: a sua (na categoria escolhida)
 * e a dos amigos (`parteDeTerceiros`, fora do planejamento), cada uma com suas parcelas.
 * `reaproveitar` mantém o id, o grupo e a data de criação quando se edita um lançamento existente.
 */
export function gerarLancamentos(
  dados: DadosLancamento,
  novoId: () => string,
  agora: number,
  reaproveitar?: Reaproveitar,
): Lancamento[] {
  const criadoEm = reaproveitar?.criadoEm ?? agora
  if (!ehDivisao(dados)) return gerarParte(dados, novoId, criadoEm, reaproveitar?.id, reaproveitar?.grupoParcelasId)

  const minhaParte = dados.minhaParte!
  const divisaoId = reaproveitar?.divisaoId ?? novoId()
  const minha = minhaParte > 0 ? gerarParte({ ...dados, valor: minhaParte }, novoId, criadoEm, reaproveitar?.id) : []
  const amigos = gerarParte(
    { ...dados, valor: dados.valor - minhaParte, categoriaId: dados.categoriaAmigos || dados.categoriaId },
    novoId,
    criadoEm,
  ).map((l) => ({ ...l, parteDeTerceiros: true }))
  return [...minha, ...amigos].map((l) => ({ ...l, divisaoId }))
}

/** Dados para o formulário a partir de um lançamento gravado (e das demais parcelas/partes, se houver). */
export function dadosDoLancamento(lancamento: Lancamento, grupo: Lancamento[] = [lancamento]): DadosLancamento {
  const registros = grupo.length > 1 ? grupo : [lancamento]
  const soma = (lista: Lancamento[]) => lista.reduce((s, l) => s + l.valor, 0)
  const dividido = registros.some((l) => l.divisaoId)
  const minhas = registros.filter((l) => !l.parteDeTerceiros)
  const amigos = registros.filter((l) => l.parteDeTerceiros)
  // A "cara" da compra vem da sua parte (ou dos amigos, se você não ficou com nada).
  const base = minhas[0] ?? lancamento
  return {
    tipo: base.tipo,
    metodo: base.metodo,
    valor: soma(registros),
    descricao: base.descricao,
    categoriaId: base.categoriaId,
    dataCompra: base.dataCompra,
    cartaoId: base.cartaoId,
    contaId: base.contaId,
    parcelas: base.parcela?.total ?? 1,
    observacao: base.observacao ?? '',
    tags: base.tags,
    ...(dividido ? { minhaParte: soma(minhas), categoriaAmigos: amigos[0]?.categoriaId } : {}),
  }
}

/** "#Viagem-Rio, trabalho  #viagem-rio" → ["viagem-rio", "trabalho"]. */
export function lerTags(texto: string): string[] {
  const tags = texto
    .split(/[\s,;]+/)
    .map((t) => t.replace(/^#+/, '').trim().toLowerCase())
    .filter(Boolean)
  return [...new Set(tags)]
}

// Recorrências: despesas e receitas fixas (assinaturas, aluguel, salário) que acontecem todo mês.
import type { Recorrencia } from '@/db/tipos'
import { ultimoDiaDoMes, type DataISO } from './datas'
import type { DadosLancamento } from './parcelas'

export interface Ocorrencia {
  /** Mês da ocorrência, "aaaa-mm" (identifica a ocorrência mesmo se a data do lançamento mudar). */
  mes: string
  data: DataISO
}

/**
 * Faixa de datas que as recorrências aceitam. Protege contra anos digitados pela metade
 * (ex.: "0002" enquanto se digita 2026), que fariam o app calcular milhares de meses.
 */
export const DATA_MINIMA: DataISO = '2000-01-01'
export const DATA_MAXIMA: DataISO = '2100-12-31'

export function dataValida(data: DataISO | undefined): boolean {
  return !!data && /^\d{4}-\d{2}-\d{2}$/.test(data) && data >= DATA_MINIMA && data <= DATA_MAXIMA
}

const doisDigitos = (n: number) => String(n).padStart(2, '0')

export function mesDaData(data: DataISO): string {
  return data.slice(0, 7)
}

/** Data da ocorrência no mês, usando o último dia quando o mês é mais curto (dia 31 em abril → 30/04). */
export function dataNoMes(mes: string, dia: number): DataISO {
  const [ano, m] = mes.split('-').map(Number)
  return `${mes}-${doisDigitos(Math.min(Math.max(1, dia), ultimoDiaDoMes(ano, m - 1)))}`
}

/** Ocorrências da recorrência entre as datas (inclusive), respeitando início e fim dela. */
export function ocorrencias(rec: Pick<Recorrencia, 'dia' | 'inicio' | 'fim'>, de: DataISO, ate: DataISO): Ocorrencia[] {
  let desde = de > rec.inicio ? de : rec.inicio
  let limite = rec.fim && rec.fim < ate ? rec.fim : ate
  if (desde < DATA_MINIMA) desde = DATA_MINIMA
  if (limite > DATA_MAXIMA) limite = DATA_MAXIMA
  if (desde > limite) return []
  const lista: Ocorrencia[] = []
  const ultimoMes = mesDaData(limite)
  let [ano, m] = desde.split('-').map(Number)
  for (let mes = mesDaData(desde); mes <= ultimoMes; mes = `${ano}-${doisDigitos(m)}`) {
    const data = dataNoMes(mes, rec.dia)
    if (data >= desde && data <= limite) lista.push({ mes, data })
    m += 1
    if (m > 12) {
      m = 1
      ano += 1
    }
  }
  return lista
}

/** Próxima ocorrência a partir da data (inclusive): só precisa olhar o mês dela e o seguinte. */
export function proximaOcorrencia(
  rec: Pick<Recorrencia, 'dia' | 'inicio' | 'fim'>,
  aPartirDe: DataISO,
): Ocorrencia | undefined {
  const desde = aPartirDe > rec.inicio ? aPartirDe : rec.inicio
  if (!dataValida(desde)) return undefined
  const [ano, m] = desde.split('-').map(Number)
  const mesSeguinte = m === 12 ? `${ano + 1}-01` : `${ano}-${doisDigitos(m + 1)}`
  return ocorrencias(rec, desde, `${mesSeguinte}-31`)[0]
}

/** Ocorrências que já deviam ter sido lançadas até hoje e ainda não foram (nem puladas). */
export function ocorrenciasDevidas(
  rec: Pick<Recorrencia, 'dia' | 'inicio' | 'fim' | 'puladas'>,
  hoje: DataISO,
  mesesLancados: Set<string>,
): Ocorrencia[] {
  const puladas = new Set(rec.puladas ?? [])
  return ocorrencias(rec, rec.inicio, hoje).filter((o) => !mesesLancados.has(o.mes) && !puladas.has(o.mes))
}

/** Dados do lançamento de uma ocorrência. */
export function dadosDaOcorrencia(rec: Recorrencia, o: Ocorrencia): DadosLancamento {
  return {
    tipo: rec.metodo === 'credito' ? 'despesa' : rec.tipo,
    metodo: rec.metodo,
    valor: rec.valor,
    descricao: rec.descricao,
    categoriaId: rec.categoriaId,
    dataCompra: o.data,
    cartaoId: rec.cartaoId,
    contaId: rec.contaId,
    parcelas: 1,
    observacao: '',
    tags: rec.tags,
  }
}

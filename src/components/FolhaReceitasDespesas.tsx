// Receitas ou despesas do ciclo, separadas por categoria (ao tocar no cartão do saldo, no Início).
import clsx from 'clsx'
import { motion } from 'motion/react'
import { useMemo, useState } from 'react'
import type { Tipo } from '@/db/tipos'
import { agruparPorCategoria, type ItemCompetencia } from '@/utils/competencia'
import { LinhaLancamento, ListaPorDia, useReferencias } from './ListaLancamentos'
import { Folha, Segmentado, Vazio, useFolha } from './ui'
import { ValorPrivado } from './Valor'

type Visao = 'categoria' | 'data'

export function FolhaReceitasDespesas({
  tipo,
  itens,
  periodo,
  aoFechar,
}: {
  tipo: Tipo
  /** Todos os itens do ciclo; a folha separa os do tipo pedido. */
  itens: ItemCompetencia[]
  /** Ex.: "01/12 – 31/12". */
  periodo: string
  aoFechar: () => void
}) {
  const controle = useFolha(aoFechar)
  const refs = useReferencias()
  const [visao, setVisao] = useState<Visao>('categoria')
  const doTipo = useMemo(() => itens.filter((i) => i.lancamento.tipo === tipo), [itens, tipo])
  const grupos = useMemo(() => agruparPorCategoria(doTipo), [doTipo])
  const total = grupos.reduce((s, g) => s + g.total, 0)
  const receita = tipo === 'receita'

  return (
    <Folha controle={controle} titulo={receita ? 'Receitas do ciclo' : 'Despesas do ciclo'}>
      {refs &&
        (doTipo.length ? (
          <>
            <div className="mb-4 flex items-end justify-between gap-3 px-1">
              <div className="min-w-0">
                <p className="text-[13px] text-suave">{periodo}</p>
                <ValorPrivado
                  centavos={total}
                  className={clsx('numeros block truncate text-[28px] font-bold leading-tight tracking-tight', receita && 'text-receita')}
                />
              </div>
              <p className="shrink-0 pb-1 text-sm text-suave">
                {doTipo.length} lançamento{doTipo.length === 1 ? '' : 's'}
              </p>
            </div>
            <Segmentado
              rotulo="Organizar a lista"
              valor={visao}
              aoMudar={setVisao}
              opcoes={[
                { valor: 'categoria', texto: 'Por categoria' },
                { valor: 'data', texto: 'Por data' },
              ]}
            />
            <div className="mt-5">
              {visao === 'data' ? (
                <ListaPorDia itens={doTipo} refs={refs} />
              ) : (
                <div className="space-y-5">
                  {grupos.map((g) => {
                    const c = refs.categorias.get(g.categoriaId)
                    const fracao = total > 0 ? g.total / total : 0
                    return (
                      <section key={g.categoriaId}>
                        <div className="mb-1.5 flex items-center gap-2 px-1">
                          <span className="text-lg leading-none" aria-hidden>
                            {c?.icone ?? '❔'}
                          </span>
                          <h3 className="min-w-0 truncate text-[15px] font-semibold">{c?.nome ?? 'Sem categoria'}</h3>
                          {c?.foraDoPlano && (
                            <span className="shrink-0 rounded-full bg-cartao-2 px-2 py-px text-[11px] font-bold text-suave">
                              fora do plano
                            </span>
                          )}
                          <ValorPrivado centavos={g.total} className="numeros ml-auto shrink-0 text-[15px] font-semibold" />
                        </div>
                        <div className="mx-1 mb-2.5 flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-cartao-2" aria-hidden>
                            <motion.div
                              className="h-full rounded-full"
                              style={{ backgroundColor: c?.cor ?? '#868e96' }}
                              initial={{ width: 0 }}
                              animate={{ width: `${Math.max(fracao * 100, 1.5)}%` }}
                              transition={{ type: 'spring', stiffness: 110, damping: 22 }}
                            />
                          </div>
                          <span className="numeros w-9 text-right text-xs font-medium text-suave">
                            {Math.round(fracao * 100)}%
                          </span>
                        </div>
                        <div className="divide-y divide-borda overflow-hidden rounded-3xl bg-cartao shadow-cartao">
                          {g.itens.map((item) => (
                            <LinhaLancamento key={item.id} item={item} refs={refs} mostrarData />
                          ))}
                        </div>
                      </section>
                    )
                  })}
                </div>
              )}
            </div>
          </>
        ) : (
          <Vazio>{receita ? 'Nenhuma receita neste ciclo.' : 'Nenhuma despesa neste ciclo.'}</Vazio>
        ))}
    </Folha>
  )
}

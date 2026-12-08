import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { db } from '@/db/banco'
import type { Categoria } from '@/db/tipos'

/** Todas as categorias (ativas e arquivadas), na ordem da lista. `undefined` enquanto carrega. */
export function useCategorias(): Categoria[] | undefined {
  return useLiveQuery(() => db.categorias.orderBy('ordem').toArray())
}

/** Ids das categorias marcadas "Não contar no planejamento". `undefined` enquanto carrega. */
export function useForaDoPlano(): ReadonlySet<string> | undefined {
  const categorias = useCategorias()
  return useMemo(
    () => (categorias ? new Set(categorias.filter((c) => c.foraDoPlano).map((c) => c.id)) : undefined),
    [categorias],
  )
}

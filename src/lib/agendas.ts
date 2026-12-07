/** Uma aba da Agenda: a geral da São João (id null) ou uma agenda separada. */
export type AbaAgenda = { id: string | null; nome: string; cor: string | null; ordem: number | null };

/**
 * Ordem das abas: primeiro as que têm posição definida; as sem posição vão para o fim,
 * em ordem alfabética. Sem nada definido, a geral (posição 0) fica na frente.
 */
export function ordenarAbas<T extends AbaAgenda>(abas: T[]): T[] {
  const pos = (a: T) => a.ordem ?? Number.MAX_SAFE_INTEGER;
  return [...abas].sort((a, b) => pos(a) - pos(b) || a.nome.localeCompare(b.nome, "pt-BR"));
}

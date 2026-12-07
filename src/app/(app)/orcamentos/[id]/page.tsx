import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Botao, Campo, Cartao, Selo, Tabela, Titulo, inputCls } from "@/components/ui";
import { ROTULOS, brl, decimal, data, dataHora, linkWhats, preencher } from "@/lib/format";
import { enderecoDoSite } from "@/lib/site";
import { Copiar } from "@/components/copiar";
import { adicionarItem, aprovar, atualizarItem, atualizarOrcamento, mudarStatus, removerItem } from "../actions";
import { ProcurarProduto } from "../procurar";
import { AcoesLinha, BotaoCancelar, BotaoExcluir, JanelaEditar, LinkEditar, FormAuto } from "@/components/acoes";
import { CamposOrcamento } from "../campos";
import { Previsao } from "../previsao";
import { CalculadoraMargem } from "../margem";
import { hojeISO } from "@/lib/format";
import { diasUteisEntre, somarDiasUteis } from "@/lib/dias-uteis";
import type { PerfilMargem } from "../actions";
import { ImportarProjeto } from "../importar";

export default async function OrcamentoPage({ params, searchParams }: PageProps<"/orcamentos/[id]">) {
  const { id } = await params;
  const { editar } = await searchParams;
  const supabase = await createClient();
  const [{ data: o }, { data: itens }, { data: produtos }, { data: pedido }, { data: parceiros }, { data: cfg }] = await Promise.all([
    supabase.from("orcamentos_resumo").select("*").eq("id", id).maybeSingle(),
    supabase.from("orcamento_itens").select("*").eq("orcamento_id", id).order("ordem").order("criado_em"),
    supabase.from("produtos").select("id, nome, preco_venda, tipo, estoque_atual, unidade_medida").eq("ativo", true).order("nome"),
    supabase.from("pedidos").select("id, numero").eq("orcamento_id", id).maybeSingle(),
    supabase.from("parceiros").select("id, nome, tipo").eq("ativo", true).order("nome"),
    supabase.from("configuracoes").select("margem_minima, markup_padrao, nome_fantasia, msg_orcamento, markup_perfil_baixo, markup_perfil_medio, markup_perfil_alto, prazo_orcamento_dias_uteis").single(),
  ]);
  const [{ data: extra }, { data: cli }, site] = await Promise.all([
    supabase.from("orcamentos").select("token, visualizado_em, aceite_em, aceite_nome, aberturas, ultima_abertura_em, solicitado_em, perfil_margem").eq("id", id).maybeSingle(),
    supabase.from("clientes").select("telefone").eq("id", o?.cliente_id ?? "").maybeSingle(),
    enderecoDoSite(),
  ]);
  if (!o) notFound();
  const editavel = o.status !== "aprovado";
  const linkProposta = extra ? `${site}/p/${extra.token}` : null;
  const msgWhats = linkProposta
    ? preencher(cfg?.msg_orcamento ?? "{link}", { cliente: o.cliente_nome?.split(" ")[0], empresa: cfg?.nome_fantasia, valor: brl(o.total), link: linkProposta })
    : undefined;
  const whats = linkWhats(cli?.telefone, msgWhats);
  const markupPadrao = Number(cfg?.markup_padrao ?? 1);
  const markups = {
    baixo: Number(cfg?.markup_perfil_baixo) || markupPadrao,
    medio: Number(cfg?.markup_perfil_medio) || markupPadrao,
    alto: Number(cfg?.markup_perfil_alto) || markupPadrao,
  };
  const perfil = (extra?.perfil_margem ?? null) as PerfilMargem | null;
  const markupEmUso = perfil ? markups[perfil] : markupPadrao;
  // prazo para o orçamento ficar pronto: X dias úteis depois do pedido do comercial
  const hoje = hojeISO();
  const entregarAte = extra?.solicitado_em ? somarDiasUteis(extra.solicitado_em, Number(cfg?.prazo_orcamento_dias_uteis ?? 5)) : null;
  const faltam = entregarAte ? diasUteisEntre(hoje, entregarAte) : null;
  const ambientes = Array.from(new Set((itens ?? []).map((i) => i.ambiente).filter(Boolean))) as string[];

  return (
    <>
      <Titulo
        acao={
          <div className="flex flex-wrap gap-2">
            <Link href={`/orcamentos/${id}/imprimir`} className="rounded-full border border-stone-200 bg-white px-5 py-2 text-sm font-medium text-stone-800 transition hover:border-violeta/40 hover:text-violeta">Imprimir / PDF</Link>
            {o.status === "rascunho" && (
              <form action={mudarStatus.bind(null, id, "enviado")}><Botao variante="secundario">Marcar como enviado</Botao></form>
            )}
            {editavel && o.status !== "recusado" && (
              <form action={mudarStatus.bind(null, id, "recusado")}><Botao variante="secundario">Recusado</Botao></form>
            )}
            {editavel && (itens?.length ?? 0) > 0 && (
              <form action={aprovar.bind(null, id)}><Botao>Aprovar e gerar pedido</Botao></form>
            )}
          </div>
        }
      >
        Orçamento #{o.numero} <Selo>{ROTULOS.statusOrcamento[o.status as keyof typeof ROTULOS.statusOrcamento]}</Selo>
      </Titulo>

      <p className="mb-6 text-sm text-stone-600">
        Cliente: <Link href={`/clientes/${o.cliente_id}`} className="font-medium text-madeira-700 hover:underline">{o.cliente_nome}</Link>
        {entregarAte && o.status === "rascunho" && (
          <> · Entregar ao cliente até <strong className={faltam! < 0 ? "text-rosa" : ""}>{data(entregarAte)}</strong>{" "}
            ({faltam! < 0 ? `${-faltam!} dia(s) útil(eis) de atraso` : faltam === 0 ? "hoje" : `faltam ${faltam} dia(s) útil(eis)`}, {Number(cfg?.prazo_orcamento_dias_uteis ?? 5)} dias úteis após o pedido do comercial)</>
        )}
        {pedido && <> · Virou o <Link href={`/pedidos/${pedido.id}`} className="font-medium text-madeira-700 hover:underline">pedido #{pedido.numero}</Link></>}
      </p>

      {linkProposta && (itens?.length ?? 0) > 0 && (
        <div className="vidro mb-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-semibold">
              Proposta online
              {extra?.aceite_em ? <Selo cor="green">Aceita por {extra.aceite_nome} em {data(extra.aceite_em)}</Selo>
                : extra?.visualizado_em ? <Selo cor="blue">Cliente abriu {extra.aberturas > 1 ? `${extra.aberturas} vezes, a última em ${dataHora(extra.ultima_abertura_em)}` : `em ${dataHora(extra.ultima_abertura_em ?? extra.visualizado_em)}`}</Selo>
                : <Selo>Ainda não aberta</Selo>}
            </div>
            <p className="truncate text-sm text-stone-500">O cliente vê os itens por ambiente, o valor e pode aceitar pelo celular. Custos e lucro não aparecem.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={linkProposta} target="_blank" rel="noreferrer" className="rounded-full border border-stone-200 bg-white px-4 py-2 text-sm font-medium text-stone-800 transition hover:border-violeta/40 hover:text-violeta">Ver como cliente</a>
            <Copiar texto={linkProposta} />
            {whats && <a href={whats} target="_blank" rel="noreferrer" className="rounded-full bg-[#25d366] px-4 py-2 text-sm font-semibold text-white transition hover:brightness-105">Enviar no WhatsApp</a>}
          </div>
        </div>
      )}

      <div className="mb-8 grid gap-6 2xl:grid-cols-3">
        <div className="2xl:col-span-2">
          <h2 className="mb-3 text-lg font-semibold">Itens</h2>
          <Tabela cabecalho={["Ambiente", "Descrição", "Qtd", "Custo unit.", "Venda unit.", "Total", ""]} vazio={!itens?.length}>
            {itens?.map((i) => (
              <tr key={i.id}>
                <td className="px-4 py-3">{i.ambiente ?? "—"}</td>
                <td className="px-4 py-3">{i.descricao}</td>
                <td className="px-4 py-3">{Number(i.quantidade)}</td>
                <td className="px-4 py-3 text-stone-500">{brl(i.custo_unitario)}</td>
                <td className="px-4 py-3">{brl(i.preco_unitario)}</td>
                <td className="px-4 py-3 font-medium">{brl(Number(i.quantidade) * Number(i.preco_unitario))}</td>
                <td className="whitespace-nowrap px-4 py-2">
                  {editavel && (
                    <AcoesLinha>
                      <LinkEditar id={i.id} />
                      <BotaoExcluir
                        acao={removerItem.bind(null, id, i.id)}
                        titulo="Remover este item do orçamento?"
                        detalhe={<>{i.descricao} · <strong className="font-mono">{brl(Number(i.quantidade) * Number(i.preco_unitario))}</strong></>}
                        aviso="Item removido"
                      />
                    </AcoesLinha>
                  )}
                </td>
              </tr>
            ))}
          </Tabela>
          <div className="mt-3 text-right text-sm">
            <div>Subtotal: {brl(o.subtotal)}</div>
            {Number(o.desconto) > 0 && <div>Desconto: −{brl(o.desconto)}</div>}
            <div className="text-lg font-semibold">Total: {brl(o.total)}</div>
          </div>
        </div>
        <div>
          <Previsao r={o} margemMinima={Number(cfg?.margem_minima ?? 0)} />
          <p className="mt-2 text-xs text-stone-500">Só a equipe vê este quadro. Ele não sai no PDF do cliente.</p>
          <div className="mt-4">
            <CalculadoraMargem
              orcamentoId={id}
              custo={Number(o.custo_total ?? 0)}
              venda={Number(o.subtotal ?? 0)}
              perfil={perfil}
              markups={markups}
              editavel={editavel}
            />
          </div>
        </div>
      </div>

      {editavel && <div className="mb-4"><ImportarProjeto orcamentoId={id} markup={markupEmUso} /></div>}

      {editavel && (
        <Cartao className="mb-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-semibold">Adicionar item</h3>
            <ProcurarProduto orcamentoId={id} produtos={produtos ?? []} ambientes={ambientes} />
          </div>
          <form action={adicionarItem.bind(null, id)} className="grid gap-3 md:grid-cols-12">
            <Campo rotulo="Ambiente" className="md:col-span-2">
              <input name="ambiente" list="ambientes" placeholder="Cozinha" className={inputCls} />
              <datalist id="ambientes">
                {Array.from(new Set([...ambientes, "Cozinha", "Dormitório casal", "Dormitório solteiro", "Banheiro", "Sala", "Home office", "Área de serviço", "Closet"])).map((a) => <option key={a} value={a} />)}
              </datalist>
            </Campo>
            <Campo rotulo="Produto do catálogo" className="md:col-span-3">
              <select name="produto_id" defaultValue="" className={inputCls}>
                <option value="">— item sob medida —</option>
                {produtos?.map((p) => <option key={p.id} value={p.id}>{p.nome} ({brl(p.preco_venda)})</option>)}
              </select>
            </Campo>
            <Campo rotulo="Descrição" className="md:col-span-3">
              <input name="descricao" placeholder="Armário aéreo em MDF branco" className={inputCls} />
            </Campo>
            <Campo rotulo="Qtd" className="md:col-span-1">
              <input name="quantidade" inputMode="decimal" defaultValue="1" className={inputCls} />
            </Campo>
            <Campo rotulo="Custo unit." className="md:col-span-1">
              <input name="custo_unitario" inputMode="decimal" className={inputCls} />
            </Campo>
            <Campo rotulo="Venda unit." className="md:col-span-1">
              <input name="preco_unitario" inputMode="decimal" className={inputCls} />
            </Campo>
            <div className="flex items-end md:col-span-1"><Botao type="submit">+</Botao></div>
          </form>
          <p className="mt-2 text-xs text-stone-500">
            Deixe o valor de venda em branco para calcular pelo markup ({markupEmUso.toLocaleString("pt-BR", { maximumFractionDigits: 3 })}× o custo{perfil ? `, perfil ${perfil === "medio" ? "médio" : perfil}` : ""}). Produtos do catálogo trazem custo e preço do cadastro.
          </p>
        </Cartao>
      )}

      <h2 className="mb-3 text-lg font-semibold">Dados do orçamento</h2>
      <Cartao>
        <FormAuto acao={atualizarOrcamento.bind(null, id)} className="grid gap-4 md:grid-cols-6">
          <fieldset disabled={!editavel} className="contents">
            <CamposOrcamento o={{ ...o, solicitado_em: extra?.solicitado_em ?? null }} parceiros={parceiros ?? []} />
            {editavel && <div className="md:col-span-6"><Botao type="submit">Salvar</Botao></div>}
          </fieldset>
        </FormAuto>
      </Cartao>

      {(() => {
        const item = editavel && typeof editar === "string" ? itens?.find((x) => x.id === editar) : undefined;
        return item ? (
          <JanelaEditar key={item.id} titulo="Alterar item" descricao={item.descricao} aviso="Item salvo">
            <form action={atualizarItem.bind(null, id, item.id)} className="grid gap-3 md:grid-cols-6">
              <Campo rotulo="Ambiente" className="md:col-span-2">
                <input name="ambiente" list="ambientes" defaultValue={item.ambiente ?? ""} className={inputCls} />
              </Campo>
              <Campo rotulo="Descrição *" className="md:col-span-4">
                <input name="descricao" required defaultValue={item.descricao ?? ""} className={inputCls} />
              </Campo>
              <Campo rotulo="Qtd" className="md:col-span-2">
                <input name="quantidade" inputMode="decimal" defaultValue={decimal(item.quantidade ?? 1)} className={inputCls} />
              </Campo>
              <Campo rotulo="Custo unit. (R$)" className="md:col-span-2">
                <input name="custo_unitario" inputMode="decimal" defaultValue={decimal(item.custo_unitario ?? 0)} className={inputCls} />
              </Campo>
              <Campo rotulo="Venda unit. (R$)" className="md:col-span-2">
                <input name="preco_unitario" inputMode="decimal" defaultValue={decimal(item.preco_unitario ?? 0)} className={inputCls} />
              </Campo>
              <div className="flex gap-2 md:col-span-6">
                <Botao type="submit">Salvar alterações</Botao>
                <BotaoCancelar />
              </div>
            </form>
          </JanelaEditar>
        ) : null;
      })()}
    </>
  );
}

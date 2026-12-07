import { connection } from "next/server";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Titulo } from "@/components/ui";
import { ROTULOS2, hojeISO } from "@/lib/format";
import { JanelaBotao } from "@/components/janela";
import { baixarAgenda, lerAgenda } from "@/lib/ics";
import { AdicionarAgenda, ComoPegarLink, EditarAgenda, EditarAgendaGeral, LigarGoogleGeral, OrdemDasAgendas } from "./google";
import { ordenarAbas } from "@/lib/agendas";
import { tirarAgenda } from "./actions";
import { BotaoExcluir } from "@/components/acoes";
import { CORES_AGENDA } from "@/lib/cores-agenda";
import { perfilAtual } from "@/lib/perfil";

type Evento = {
  data: string;
  hora?: string;
  titulo: string;
  sub: string;
  href: string;
  tipo: "marco" | "chamado" | "venda" | "google";
  externo?: boolean;
  cor?: string;
  feito?: boolean;
  atrasado?: boolean;
};

type Vista = "mes" | "semana" | "dia";

const COR = {
  marco: "bg-violeta/10 text-violeta",
  chamado: "bg-rosa/10 text-rosa",
  venda: "bg-ciano/10 text-[#0089a8]",
  google: "",
};

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const SEMANA_LONGA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

/* datas no formato AAAA-MM-DD, contadas em UTC para não sofrer com fuso */
const ms = (d: string) => Date.parse(`${d}T00:00:00Z`);
const isoDe = (t: number) => new Date(t).toISOString().slice(0, 10);
const somar = (d: string, dias: number) => isoDe(ms(d) + dias * 86_400_000);
const diaSemana = (d: string) => new Date(ms(d)).getUTCDay();
/** Posição na semana começando na segunda: segunda = 0 … domingo = 6. */
const posSemana = (d: string) => (diaSemana(d) + 6) % 7;
const somarMeses = (d: string, n: number) => {
  const x = new Date(ms(d));
  return isoDe(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + n, 1));
};
const diaMes = (d: string) => `${Number(d.slice(8))} de ${MESES[Number(d.slice(5, 7)) - 1]}`;

export default async function AgendaPage({ searchParams }: PageProps<"/agenda">) {
  await connection(); // a data de hoje muda: a tela é sempre montada na hora
  const sp = await searchParams;
  const hoje = hojeISO();
  const txt = (k: string) => (typeof sp[k] === "string" && sp[k] ? (sp[k] as string) : null);

  // como ver: semana (padrão), mês ou dia, a partir da data de referência
  const vista: Vista = txt("vista") === "mes" || txt("vista") === "dia" ? (txt("vista") as Vista) : "semana";
  const antigoMes = txt("mes"); // links antigos usavam ?mes=AAAA-MM
  const ref = /^\d{4}-\d{2}-\d{2}$/.test(txt("d") ?? "") ? txt("d")! : antigoMes && /^\d{4}-\d{2}$/.test(antigoMes) ? `${antigoMes}-01` : hoje;
  const resp = txt("resp");
  const ag = txt("ag"); // null = agenda geral da São João, ou o id de uma agenda separada (ex.: Andreina)

  let inicio: string, fim: string;
  if (vista === "mes") {
    inicio = `${ref.slice(0, 7)}-01`;
    fim = somar(somarMeses(inicio, 1), -1);
  } else if (vista === "semana") {
    inicio = somar(ref, -posSemana(ref));
    fim = somar(inicio, 6);
  } else {
    inicio = fim = ref;
  }
  const anterior = vista === "mes" ? somarMeses(inicio, -1) : somar(ref, vista === "semana" ? -7 : -1);
  const proximo = vista === "mes" ? somarMeses(inicio, 1) : somar(ref, vista === "semana" ? 7 : 1);
  const titulo =
    vista === "mes"
      ? `${MESES[Number(inicio.slice(5, 7)) - 1]} ${inicio.slice(0, 4)}`
      : vista === "semana"
        ? inicio.slice(5, 7) === fim.slice(5, 7)
          ? `${Number(inicio.slice(8))} a ${diaMes(fim)} ${fim.slice(0, 4)}`
          : `${diaMes(inicio)} a ${diaMes(fim)} ${fim.slice(0, 4)}`
        : `${SEMANA_LONGA[diaSemana(ref)]}, ${diaMes(ref)} ${ref.slice(0, 4)}`;
  const estaNoPeriodo = hoje >= inicio && hoje <= fim;

  const link = (mudar: Record<string, string | null>) => {
    const p = new URLSearchParams();
    const atual: Record<string, string | null> = { vista, d: ref, resp, ag, ...mudar };
    for (const [k, v] of Object.entries(atual)) if (v && !(k === "vista" && v === "semana")) p.set(k, v);
    return `/agenda?${p}`;
  };

  const supabase = await createClient();
  const perfil = await perfilAtual();
  const ehAdmin = perfil?.papel === "admin";
  // cada agenda separada só mostra o Google Agenda dela; a geral mostra o sistema e o Google da empresa
  const [{ data: agendas }, { data: geral }] = await Promise.all([
    supabase.from("agendas_google").select("id, nome, url, cor, geral, user_id, ordem").order("criado_em"),
    supabase.from("agenda_geral").select("nome, cor, ordem").maybeSingle(),
  ]);
  const separadas = (agendas ?? []).filter((a) => !a.geral);
  // abas na ordem escolhida pela equipe (sem escolha: a geral na frente e as outras em ordem alfabética)
  const abaGeral = { id: null as string | null, nome: geral?.nome ?? "São João", cor: (geral?.cor ?? null) as string | null, ordem: geral?.ordem ?? 0 };
  const abas = ordenarAbas([abaGeral, ...separadas.map((a) => ({ id: a.id as string | null, nome: a.nome as string, cor: a.cor as string | null, ordem: a.ordem as number | null }))]);
  const daEmpresa = (agendas ?? []).filter((a) => a.geral);
  const atual = separadas.find((a) => a.id === ag) ?? null;
  const verSistema = !atual;
  let qm = supabase
    .from("pedido_marcos")
    .select("id, tipo, previsto, realizado, pedido_id, responsavel:responsavel_id(nome), pedidos!inner(numero, status, clientes(nome))")
    .gte("previsto", inicio).lte("previsto", fim)
    .neq("pedidos.status", "cancelado");
  let qc = supabase.from("chamados").select("id, numero, status, data_agendada, responsavel:responsavel_id(nome), clientes(nome)").gte("data_agendada", inicio).lte("data_agendada", fim);
  let qn = supabase.from("negociacoes").select("id, titulo, proxima_acao, proxima_acao_data, vendedor:vendedor_id(nome), clientes(nome)").gte("proxima_acao_data", inicio).lte("proxima_acao_data", fim).not("etapa", "in", "(ganho,perdido)");
  if (resp) {
    qm = qm.eq("responsavel_id", resp);
    qc = qc.eq("responsavel_id", resp);
    qn = qn.eq("vendedor_id", resp);
  }
  const vazio = Promise.resolve({ data: [] as never[] });
  const [{ data: marcos }, { data: chamados }, { data: negs }, { data: pessoas }] = await Promise.all([
    verSistema ? qm : vazio,
    verSistema ? qc : vazio,
    verSistema ? qn : vazio,
    supabase.from("parceiros").select("id, nome, tipo").in("tipo", ["montador", "vendedor"]).eq("ativo", true).order("nome"),
  ]);

  // compromissos do Google Agenda: baixados na hora, direto do Google (só as agendas filtradas)
  const visiveis = atual ? [atual] : resp ? [] : daEmpresa;
  const arquivos = await Promise.all(visiveis.map((a) => baixarAgenda(a.url)));
  const comFalha = visiveis.filter((_, i) => !arquivos[i]).map((a) => a.nome);
  const doGoogle = arquivos.flatMap((t, i) => (t ? lerAgenda(t, inicio, fim).map((e) => ({ ...e, agenda: visiveis[i] })) : []));

  const nome = (x: unknown) => (x as { nome: string } | null)?.nome ?? "";
  const eventos: Evento[] = [
    ...(marcos ?? []).map((mm) => {
      const p = mm.pedidos as unknown as { numero: number; clientes: { nome: string } };
      return {
        data: mm.previsto!,
        titulo: `${ROTULOS2.marco[mm.tipo as keyof typeof ROTULOS2.marco]} · ${p.clientes?.nome}`,
        sub: [`pedido #${p.numero}`, nome(mm.responsavel)].filter(Boolean).join(" · "),
        href: `/pedidos/${mm.pedido_id}`,
        tipo: "marco" as const,
        feito: Boolean(mm.realizado),
        atrasado: !mm.realizado && mm.previsto! < hoje,
      };
    }),
    ...(chamados ?? []).map((c) => ({
      data: c.data_agendada!,
      titulo: `Assistência · ${nome(c.clientes)}`,
      sub: [`#${c.numero}`, nome(c.responsavel)].filter(Boolean).join(" · "),
      href: `/assistencia`,
      tipo: "chamado" as const,
      feito: c.status === "resolvido",
      atrasado: c.status !== "resolvido" && c.data_agendada! < hoje,
    })),
    ...(negs ?? []).map((n) => ({
      data: n.proxima_acao_data!,
      titulo: `${n.proxima_acao ?? "Retorno"} · ${nome(n.clientes)}`,
      sub: [n.titulo, nome(n.vendedor)].filter(Boolean).join(" · "),
      href: `/crm/${n.id}`,
      tipo: "venda" as const,
      atrasado: n.proxima_acao_data! < hoje,
    })),
    ...doGoogle.map((g) => ({
      data: g.data,
      hora: g.hora ?? undefined,
      titulo: g.titulo,
      sub: [atual ? "" : g.agenda.nome, g.local].filter(Boolean).join(" · "),
      cor: g.agenda.cor as string,
      href: `https://calendar.google.com/calendar/r/day/${g.data.replaceAll("-", "/")}`,
      tipo: "google" as const,
      externo: true,
    })),
  ];
  eventos.sort((a, b) => a.data.localeCompare(b.data) || (a.hora ?? "").localeCompare(b.hora ?? ""));

  // a legenda só mostra o que tem compromisso no período
  const temTipo = new Set(eventos.map((e) => e.tipo));
  const agendasComEvento = (atual ? [] : daEmpresa).filter((a) => doGoogle.some((g) => g.agenda.id === a.id));
  const usadas = new Set((agendas ?? []).map((a) => a.cor));
  const proximaCor = CORES_AGENDA.find((c) => !usadas.has(c.cor))?.cor;
  const estilo = (e: Evento) => (e.cor ? { backgroundColor: `${e.cor}1f`, color: e.cor, boxShadow: `inset 3px 0 0 ${e.cor}` } : undefined);
  const externo = (e: Evento) => (e.externo ? { target: "_blank", rel: "noreferrer" } : {});
  const classe = (e: Evento) => `${COR[e.tipo]} ${e.feito ? "line-through opacity-50" : ""} ${e.atrasado ? "ring-1 ring-rosa" : ""}`;

  const porDia = new Map<string, Evento[]>();
  for (const e of eventos) porDia.set(e.data, [...(porDia.get(e.data) ?? []), e]);

  const dias = Array.from({ length: Math.round((ms(fim) - ms(inicio)) / 86_400_000) + 1 }, (_, i) => somar(inicio, i));
  const celulasMes: (string | null)[] = [...Array.from({ length: posSemana(inicio) }, () => null), ...dias];
  while (celulasMes.length % 7) celulasMes.push(null);

  const botaoNav = "rounded-full border border-stone-200 bg-white px-3 py-1.5 text-sm hover:border-violeta/40";

  return (
    <>
      {/* uma aba para cada agenda, na ordem escolhida; sem agenda escolhida abre a geral da São João */}
      <nav className="mb-6 flex gap-1 overflow-x-auto border-b border-stone-200 text-sm print:hidden" aria-label="Agendas">
        {abas.map((a) => {
          const sel = (atual?.id ?? null) === a.id;
          return (
            <Link key={a.id ?? "geral"} href={link({ ag: a.id, resp: null })} aria-current={sel ? "page" : undefined} className={`-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 font-medium transition ${sel ? "border-violeta text-stone-900" : "border-transparent text-stone-500 hover:text-stone-900"}`}>
              {a.cor && <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: a.cor }} />}
              {a.nome}
            </Link>
          );
        })}
      </nav>
      <Titulo
        sub={atual ? `Compromissos do Google Agenda de ${atual.nome}, separados da agenda geral` : "Agenda geral: medições, entregas, montagens, assistência, retornos de venda e compromissos da São João"}
        acao={
          <div className="flex flex-wrap items-center gap-2">
            {atual ? (
              <JanelaBotao rotulo="Configurar agenda" titulo={`Agenda de ${atual.nome}`} variante="secundario" icone="lapis" largura="md" aviso={null}>
                <div className="flex flex-col gap-5">
                  <OrdemDasAgendas abas={abas} />
                  <EditarAgenda id={atual.id} nome={atual.nome} cor={atual.cor} falhou={comFalha.length > 0} />
                  {(ehAdmin || atual.user_id === perfil?.user_id) && (
                    <div className="border-t border-stone-100 pt-4">
                      <BotaoExcluir acao={tirarAgenda.bind(null, atual.id)} rotulo="Tirar agenda" titulo={`Tirar a agenda de ${atual.nome}?`} detalhe="Ela sai do sistema. Nada é apagado no Google Agenda." aviso="Agenda tirada" depois="/agenda" />
                    </div>
                  )}
                </div>
              </JanelaBotao>
            ) : (
              <JanelaBotao rotulo="Configurar agenda" titulo={`Agenda ${abaGeral.nome}`} descricao="A agenda geral mostra os compromissos do sistema e do Google Agenda da empresa." variante="secundario" icone="lapis" largura="md" aviso={null}>
                <div className="flex flex-col gap-5">
                  <OrdemDasAgendas abas={abas} />
                  <EditarAgendaGeral nome={abaGeral.nome} cor={abaGeral.cor} />
                  <div className="border-t border-stone-100 pt-4 text-xs font-medium text-stone-600">Google Agenda da São João</div>
                  {daEmpresa.map((a) => (
                    <div key={a.id} className="flex flex-col gap-3 rounded-lg border border-stone-200 p-3">
                      <EditarAgenda id={a.id} nome={a.nome} cor={a.cor} falhou={comFalha.includes(a.nome)} trocarLink={false} />
                      {(ehAdmin || a.user_id === perfil?.user_id) && (
                        <div><BotaoExcluir acao={tirarAgenda.bind(null, a.id)} rotulo="Desligar" titulo={`Desligar ${a.nome}?`} detalhe="Os compromissos saem da agenda geral. Nada é apagado no Google Agenda." aviso="Desligado" /></div>
                      )}
                    </div>
                  ))}
                  <ComoPegarLink botao="Ligar agenda" />
                  <div className="text-xs font-medium text-stone-600">{daEmpresa.length ? "Ligar outro Google Agenda" : "Ligar Google Agenda"}</div>
                  <LigarGoogleGeral proximaCor={proximaCor} />
                </div>
              </JanelaBotao>
            )}
            <JanelaBotao rotulo="Adicionar agenda" titulo="Adicionar agenda" descricao="Uma agenda separada (ex.: Andreina, Douglas), com os compromissos do Google Agenda da pessoa. Ela ganha um botão próprio aqui em cima." icone="mais" largura="md" aviso={null}>
              <AdicionarAgenda proximaCor={proximaCor} />
            </JanelaBotao>
          </div>
        }
      >
        Agenda
      </Titulo>
      {!!comFalha.length && <p className="mb-4 rounded-lg bg-rosa/10 p-3 text-sm text-rosa ring-1 ring-rosa/30">Não foi possível ler {comFalha.join(", ")} agora. Os outros compromissos estão normais.</p>}

      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <Link href={link({ d: anterior })} className={botaoNav} aria-label="Anterior">←</Link>
          <span className="min-w-48 text-center text-lg font-semibold first-letter:uppercase">{titulo}</span>
          <Link href={link({ d: proximo })} className={botaoNav} aria-label="Próximo">→</Link>
          {!estaNoPeriodo && <Link href={link({ d: null })} className="text-sm text-violeta hover:underline">hoje</Link>}
          <div className="ml-1 flex rounded-full border border-stone-200 bg-white p-0.5 text-sm">
            {([["dia", "Dia"], ["semana", "Semana"], ["mes", "Mês"]] as const).map(([v, r]) => (
              <Link
                key={v}
                href={link({ vista: v, d: vista === "mes" && v !== "mes" && estaNoPeriodo ? hoje : ref })}
                className={`rounded-full px-3 py-1 ${vista === v ? "bg-marinho font-semibold text-white" : "text-stone-600 hover:text-stone-900"}`}
              >
                {r}
              </Link>
            ))}
          </div>
        </div>
        {!atual && <form className="flex flex-wrap items-center gap-2">
          {vista !== "semana" && <input type="hidden" name="vista" value={vista} />}
          <input type="hidden" name="d" value={ref} />
          <select name="resp" defaultValue={resp ?? ""} className="rounded-full border border-stone-200 bg-white px-4 py-1.5 text-sm">
            <option value="">Toda a equipe</option>
            {pessoas?.map((p) => <option key={p.id} value={p.id}>{p.nome} ({ROTULOS2.tipoParceiro[p.tipo as keyof typeof ROTULOS2.tipoParceiro].toLowerCase()})</option>)}
          </select>
          <button className="rounded-full bg-marinho px-4 py-1.5 text-sm font-semibold text-white">Filtrar</button>
        </form>}
      </div>

      <div className="mb-3 flex flex-wrap gap-4 text-xs text-stone-500">
        {temTipo.has("marco") && <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-violeta" />Pedidos (medição, entrega, montagem…)</span>}
        {temTipo.has("chamado") && <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-rosa" />Assistência</span>}
        {temTipo.has("venda") && <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-ciano" />Retornos de venda</span>}
        {agendasComEvento.map((a) => (
          <span key={a.id} className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: a.cor }} />{a.nome}</span>
        ))}
      </div>

      {vista === "mes" && (
        <div className="vidro hidden overflow-hidden rounded-2xl md:block">
          <div className="grid grid-cols-7 border-b border-stone-200/70 text-[11px] font-medium uppercase tracking-wider text-stone-500">
            {[...SEMANA.slice(1), SEMANA[0]].map((d) => <div key={d} className="px-3 py-2">{d}</div>)}
          </div>
          <div className="grid grid-cols-7">
            {celulasMes.map((dia, i) => {
              const evs = dia ? porDia.get(dia) ?? [] : [];
              return (
                <div key={i} className={`min-h-28 border-b border-r border-stone-100 p-1.5 ${dia ? "" : "bg-stone-50/60"} ${(i + 1) % 7 === 0 ? "border-r-0" : ""}`}>
                  {dia && (
                    <Link href={link({ vista: "dia", d: dia })} className={`mb-1 flex h-6 w-6 items-center justify-center rounded-full text-xs hover:ring-1 hover:ring-stone-300 ${dia === hoje ? "bg-marinho font-semibold text-white" : "text-stone-500"}`}>
                      {Number(dia.slice(8))}
                    </Link>
                  )}
                  <div className="space-y-1">
                    {evs.slice(0, 4).map((e, k) => (
                      <Link key={k} href={e.href} {...externo(e)} style={estilo(e)} title={`${e.hora ? `${e.hora} ` : ""}${e.titulo} — ${e.sub}`} className={`block truncate rounded-md px-1.5 py-0.5 text-[11px] font-medium ${classe(e)}`}>
                        {e.hora && <span className="opacity-75">{e.hora} </span>}{e.titulo}
                      </Link>
                    ))}
                    {evs.length > 4 && dia && <Link href={link({ vista: "dia", d: dia })} className="block px-1.5 text-[11px] text-stone-500 hover:underline">+{evs.length - 4} mais</Link>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {vista === "semana" && (
        <div className="vidro hidden overflow-hidden rounded-2xl md:grid md:grid-cols-7">
          {dias.map((dia, i) => {
            const evs = porDia.get(dia) ?? [];
            return (
              <div key={dia} className={`flex min-h-[28rem] flex-col border-stone-100 ${i < 6 ? "border-r" : ""} ${dia === hoje ? "bg-madeira-50/60" : ""}`}>
                <Link href={link({ vista: "dia", d: dia })} className="flex items-center gap-2 border-b border-stone-200/70 px-3 py-2 hover:bg-stone-50">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-stone-500">{SEMANA[diaSemana(dia)]}</span>
                  <span className={`flex h-7 w-7 items-center justify-center rounded-full text-sm ${dia === hoje ? "bg-marinho font-semibold text-white" : "text-stone-800"}`}>{Number(dia.slice(8))}</span>
                </Link>
                <div className="flex flex-col gap-1.5 p-1.5">
                  {evs.map((e, k) => (
                    <Link key={k} href={e.href} {...externo(e)} style={estilo(e)} title={`${e.titulo} — ${e.sub}`} className={`block rounded-md px-2 py-1.5 text-xs ${classe(e)}`}>
                      {e.hora && <div className="text-[11px] font-semibold opacity-80">{e.hora}</div>}
                      <div className="line-clamp-2 font-medium">{e.titulo}</div>
                      {e.sub && <div className="truncate text-[11px] opacity-75">{e.sub}</div>}
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {vista === "dia" && (
        <div className="vidro hidden rounded-2xl p-4 md:block">
          {(porDia.get(ref) ?? []).map((e, k) => (
            <Link key={k} href={e.href} {...externo(e)} className="flex items-stretch gap-4 border-b border-stone-100 py-2 last:border-b-0">
              <div className="w-16 shrink-0 pt-2 text-right text-sm font-semibold text-stone-600">{e.hora ?? "dia todo"}</div>
              <div style={estilo(e)} className={`flex-1 rounded-lg px-3 py-2 ${classe(e)}`}>
                <div className="font-medium">{e.titulo}</div>
                {e.sub && <div className="text-xs opacity-80">{e.sub}</div>}
              </div>
            </Link>
          ))}
          {!porDia.get(ref)?.length && <p className="py-6 text-center text-sm text-stone-500">Nada agendado neste dia.</p>}
        </div>
      )}

      {/* no celular, qualquer visão vira uma lista por dia */}
      <div className="space-y-4 md:hidden">
        {[...porDia.entries()].map(([dia, evs]) => (
          <div key={dia}>
            <div className={`mb-1 text-[11px] font-medium uppercase tracking-[0.2em] ${dia === hoje ? "text-violeta" : "text-stone-500"}`}>{SEMANA[diaSemana(dia)]}, {diaMes(dia)}</div>
            <div className="space-y-1">
              {evs.map((e, k) => (
                <Link key={k} href={e.href} {...externo(e)} style={estilo(e)} className={`block rounded-xl px-3 py-2 text-sm ${classe(e)}`}>
                  <div className="font-medium">{e.hora && <span className="opacity-75">{e.hora} </span>}{e.titulo}</div>
                  <div className="text-xs opacity-80">{e.sub}</div>
                </Link>
              ))}
            </div>
          </div>
        ))}
        {!eventos.length && <p className="text-sm text-stone-400">Nada agendado neste período.</p>}
      </div>
    </>
  );
}

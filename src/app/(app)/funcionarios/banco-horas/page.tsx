import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Botao, Campo, Cartao, Selo, Tabela, Titulo, inputCls } from "@/components/ui";
import { AcoesLinha, BotaoCancelar, BotaoExcluir, JanelaEditar, LinkEditar } from "@/components/acoes";
import { JanelaBotao } from "@/components/janela";
import { data } from "@/lib/format";
import { hojeSP, limitesDoMes, mesValido } from "@/lib/funcionarios";
import { horasLegiveis } from "@/lib/ponto";
import { saldoDoPeriodo, type Atest, type DiaPonto } from "@/lib/banco-horas";
import { perfilAtual } from "@/lib/perfil";
import { TrocarMes } from "../componentes";
import { excluirLancamentoBancoHoras, salvarBancoHoras, salvarLancamentoBancoHoras } from "./actions";

const corSaldo = (min: number) => (min > 0 ? "text-neon" : min < 0 ? "text-rosa" : "text-stone-500");
const comSinal = (min: number) => (min > 0 ? `+${horasLegiveis(min)}` : horasLegiveis(min));

type Func = {
  id: string; nome: string; cargo: string | null; situacao: string | null; horas_semana: number | null;
  data_admissao: string | null; banco_horas_inicio: string | null; banco_horas_saldo_inicial: number | null;
};
type Lancamento = { id: string; funcionario_id: string; dia: string; minutos: number; motivo: string | null; criado_por_nome: string | null };
type Dados = { funcionarios: Func[]; ponto: (DiaPonto & { funcionario_id: string })[]; atestados: (Atest & { funcionario_id: string })[]; lancamentos: Lancamento[] };

/** Formulário de um lançamento de banco de horas (horas a mais ou a menos, à mão). */
function FormLancamento({ funcionarios, lancamento, acao }: { funcionarios: Func[]; lancamento?: Lancamento; acao: (form: FormData) => Promise<void> }) {
  return (
    <form action={acao} className="grid gap-3">
      <Campo rotulo="Funcionário *">
        <select name="funcionario_id" required defaultValue={lancamento?.funcionario_id ?? ""} className={inputCls}>
          <option value="" disabled>Escolha…</option>
          {funcionarios.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
        </select>
      </Campo>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Dia *"><input name="dia" type="date" required defaultValue={lancamento?.dia ?? hojeSP()} className={inputCls} /></Campo>
        <Campo rotulo="Horas *"><input name="horas" required defaultValue={lancamento ? horasLegiveis(Math.abs(lancamento.minutos)) : ""} placeholder="Ex.: 2h30 ou 1,5" className={inputCls} /></Campo>
      </div>
      <Campo rotulo="Tipo">
        <select name="tipo" defaultValue={lancamento && lancamento.minutos < 0 ? "menos" : "mais"} className={inputCls}>
          <option value="mais">Horas a mais (hora extra, trabalho fora do horário)</option>
          <option value="menos">Horas a menos (folga, saída mais cedo, compensação)</option>
        </select>
      </Campo>
      <Campo rotulo="Motivo">
        <input name="motivo" defaultValue={lancamento?.motivo ?? ""} placeholder="Ex.: montagem no sábado, folga compensada" className={inputCls} />
      </Campo>
      <div className="flex gap-2">
        <Botao type="submit">Salvar</Botao>
        <BotaoCancelar />
      </div>
    </form>
  );
}

/**
 * Banco de horas: saldo do mês e saldo acumulado de cada pessoa, a partir do relógio ponto
 * e dos lançamentos feitos à mão. Todo o escritório vê; só o administrador cadastra e altera.
 */
export default async function BancoDeHorasPage({ searchParams }: PageProps<"/funcionarios/banco-horas">) {
  const sp = await searchParams;
  const supabase = await createClient(); // antes de ler a data de hoje
  const hoje = hojeSP();
  const mes = mesValido(sp.mes) ? sp.mes : hoje.slice(0, 7);
  const { inicio, fim } = limitesDoMes(mes);

  const [perfil, { data: bruto, error }] = await Promise.all([perfilAtual(), supabase.rpc("banco_horas_dados", { p_ate: fim })]);
  const admin = perfil?.papel === "admin";
  const dados: Dados = (bruto as Dados | null) ?? { funcionarios: [], ponto: [], atestados: [], lancamentos: [] };
  const funcionarios = dados.funcionarios;

  const linhas = funcionarios
    .map((f) => {
      const dias = dados.ponto.filter((p) => p.funcionario_id === f.id);
      const ats = dados.atestados.filter((a) => a.funcionario_id === f.id);
      const lanc = dados.lancamentos.filter((l) => l.funcionario_id === f.id);
      const lancadoMes = lanc.filter((l) => l.dia >= inicio).reduce((t, l) => t + l.minutos, 0);
      const lancadoTotal = lanc.reduce((t, l) => t + l.minutos, 0);
      const saldoInicial = Number(f.banco_horas_saldo_inicial ?? 0);
      const ultimo = dias.at(-1)?.dia ?? null; // última marcação importada até o fim do mês
      const comeco = f.banco_horas_inicio ?? f.data_admissao ?? dias[0]?.dia ?? null;
      const horas = Number(f.horas_semana ?? 0);
      const temLanc = lanc.length > 0;
      if (!horas || !comeco || !ultimo) {
        return { f, horas, comeco, ultimo, mesSaldo: null, lancadoMes, temLanc, saldoMes: lancadoMes, acumulado: saldoInicial + lancadoTotal };
      }
      const ate = [fim, ultimo, hoje].sort()[0];
      const mesSaldo = saldoDoPeriodo({ de: [inicio, comeco].sort().at(-1)!, ate, horasSemana: horas, dias, atestados: ats });
      const total = saldoDoPeriodo({ de: comeco, ate, horasSemana: horas, dias, atestados: ats });
      return { f, horas, comeco, ultimo, mesSaldo, lancadoMes, temLanc, saldoMes: mesSaldo.saldo + lancadoMes, acumulado: total.saldo + saldoInicial + lancadoTotal };
    })
    .filter((l) => l.f.situacao !== "desligado" || l.mesSaldo || l.lancadoMes);

  const doMes = dados.lancamentos.filter((l) => l.dia >= inicio);
  const nome = (id: string) => funcionarios.find((f) => f.id === id)?.nome ?? "—";
  const naEmpresa = funcionarios.filter((f) => f.situacao !== "desligado");
  const emEdicao = admin && typeof sp.editar === "string" ? funcionarios.find((f) => f.id === sp.editar) : undefined;
  const lancEmEdicao = admin && typeof sp.lancamento === "string" ? dados.lancamentos.find((l) => l.id === sp.lancamento) : undefined;

  return (
    <>
      <Titulo
        sub="Horas batidas no relógio ponto menos a jornada de cada pessoa (horas por semana ÷ 5, de segunda a sexta, sem feriados), mais as horas lançadas à mão. Atestado não conta como falta."
        acao={admin ? (
          <JanelaBotao rotulo="Lançar horas" titulo="Lançar horas no banco" largura="sm" aviso="Lançamento salvo">
            <FormLancamento funcionarios={naEmpresa} acao={salvarLancamentoBancoHoras.bind(null, null)} />
          </JanelaBotao>
        ) : undefined}
      >
        Banco de horas
      </Titulo>
      {error && <Cartao className="mb-4"><p className="text-sm text-rosa">Não foi possível carregar o banco de horas. Tente de novo.</p></Cartao>}
      <div className="mb-4"><TrocarMes mes={mes} base="/funcionarios/banco-horas" /></div>
      <Tabela cabecalho={["Funcionário", "Jornada", "Previsto no mês", "Trabalhado no mês", "Lançado no mês", "Saldo do mês", "Saldo acumulado", ...(admin ? [""] : [])]} vazio={!linhas.length}>
        {linhas.map(({ f, horas, comeco, ultimo, mesSaldo, lancadoMes, temLanc, saldoMes, acumulado }) => (
          <tr key={f.id}>
            <td className="px-4 py-3">
              {admin
                ? <Link href={`/funcionarios/${f.id}?mes=${mes}#ponto`} className="font-medium text-madeira-800 hover:underline">{f.nome}</Link>
                : <span className="font-medium text-madeira-800">{f.nome}</span>}
              <div className="mt-0.5 text-xs text-stone-500">{[f.cargo, comeco && `desde ${data(comeco)}`, ultimo && `ponto até ${data(ultimo)}`].filter(Boolean).join(" · ") || "—"}</div>
            </td>
            <td className="px-4 py-3">
              {horas ? `${horas.toLocaleString("pt-BR")}h/semana` : admin
                ? <Link href={`/funcionarios/${f.id}`} className="text-xs text-madeira-700 hover:underline">informar horas por semana na ficha</Link>
                : <span className="text-xs text-stone-400">não informada</span>}
            </td>
            {mesSaldo ? (
              <>
                <td className="px-4 py-3 font-mono">{horasLegiveis(mesSaldo.previsto)}<div className="font-sans text-xs text-stone-500">{mesSaldo.diasPrevistos} dia(s) útil(eis)</div></td>
                <td className="px-4 py-3 font-mono">{horasLegiveis(mesSaldo.trabalhado)}{mesSaldo.faltas > 0 && <div className="mt-1 font-sans"><Selo cor="amber">{mesSaldo.faltas} dia(s) sem ponto</Selo></div>}</td>
              </>
            ) : (
              <td colSpan={2} className="px-4 py-3 text-sm text-stone-400">{!horas ? "Sem jornada cadastrada" : "Sem ponto importado até este mês"}</td>
            )}
            <td className={`px-4 py-3 font-mono ${lancadoMes ? corSaldo(lancadoMes) : "text-stone-400"}`}>{lancadoMes ? comSinal(lancadoMes) : "—"}</td>
            {mesSaldo || temLanc || acumulado ? (
              <>
                <td className={`px-4 py-3 font-mono font-semibold ${corSaldo(saldoMes)}`}>{comSinal(saldoMes)}</td>
                <td className={`px-4 py-3 font-mono font-semibold ${corSaldo(acumulado)}`}>{comSinal(acumulado)}</td>
              </>
            ) : (
              <td colSpan={2} className="px-4 py-3 text-stone-400">—</td>
            )}
            {admin && <td className="px-4 py-2 text-right"><LinkEditar id={f.id} /></td>}
          </tr>
        ))}
      </Tabela>

      <h2 className="mb-3 mt-8 text-base font-semibold text-stone-900">Horas lançadas no mês</h2>
      <Tabela cabecalho={["Dia", "Funcionário", "Horas", "Motivo", "Lançado por", ...(admin ? [""] : [])]} vazio={!doMes.length}>
        {doMes.map((l) => (
          <tr key={l.id}>
            <td className="px-4 py-3 whitespace-nowrap">{data(l.dia)}</td>
            <td className="px-4 py-3 font-medium text-madeira-800">{nome(l.funcionario_id)}</td>
            <td className={`px-4 py-3 font-mono font-semibold ${corSaldo(l.minutos)}`}>{comSinal(l.minutos)}</td>
            <td className="px-4 py-3 text-stone-600">{l.motivo || "—"}</td>
            <td className="px-4 py-3 text-xs text-stone-500">{l.criado_por_nome || "—"}</td>
            {admin && (
              <td className="px-4 py-2">
                <AcoesLinha>
                  <LinkEditar id={l.id} param="lancamento" />
                  <BotaoExcluir acao={excluirLancamentoBancoHoras.bind(null, l.id)} titulo="Excluir este lançamento?" detalhe={`${nome(l.funcionario_id)}: ${comSinal(l.minutos)} em ${data(l.dia)}`} aviso="Lançamento excluído" />
                </AcoesLinha>
              </td>
            )}
          </tr>
        ))}
      </Tabela>

      <Cartao className="mt-6">
        <p className="text-sm text-stone-600">
          Os dias depois da última marcação importada ainda não contam. Horas lançadas à mão (hora extra, folga, compensação) entram no saldo do mês e no acumulado.
          {admin && " No lápis de cada pessoa dá para escolher a data em que o banco de horas começou e o saldo que ela já tinha antes."}
        </p>
      </Cartao>

      {emEdicao && (
        <JanelaEditar key={emEdicao.id} titulo="Banco de horas" descricao={emEdicao.nome} aviso="Banco de horas salvo" largura="sm">
          <form action={salvarBancoHoras.bind(null, emEdicao.id)} className="grid gap-3">
            <Campo rotulo="Começou a contar em">
              <input name="banco_horas_inicio" type="date" defaultValue={emEdicao.banco_horas_inicio ?? ""} className={inputCls} />
            </Campo>
            <p className="-mt-1 text-xs text-stone-500">Em branco = desde a admissão (ou desde o primeiro ponto importado).</p>
            <Campo rotulo="Saldo que já tinha antes">
              <input name="saldo_inicial" defaultValue={emEdicao.banco_horas_saldo_inicial ? horasLegiveis(emEdicao.banco_horas_saldo_inicial).replace("−", "-") : ""} placeholder="Ex.: 5h30 ou -2h15" className={inputCls} />
            </Campo>
            <div className="flex gap-2">
              <Botao type="submit">Salvar</Botao>
              <BotaoCancelar />
            </div>
          </form>
        </JanelaEditar>
      )}

      {lancEmEdicao && (
        <JanelaEditar key={lancEmEdicao.id} param="lancamento" titulo="Alterar lançamento" descricao={nome(lancEmEdicao.funcionario_id)} aviso="Lançamento salvo" largura="sm">
          <FormLancamento funcionarios={funcionarios} lancamento={lancEmEdicao} acao={salvarLancamentoBancoHoras.bind(null, lancEmEdicao.id)} />
        </JanelaEditar>
      )}
    </>
  );
}

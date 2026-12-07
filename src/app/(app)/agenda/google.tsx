"use client";

import { useActionState, useEffect, useTransition } from "react";
import { Botao, Campo, Erro, inputCls } from "@/components/ui";
import { Icone } from "@/components/icones";
import { avisar } from "@/components/acoes";
import { JanelaBotao } from "@/components/janela";
import { CORES_AGENDA } from "@/lib/cores-agenda";
import { adicionarAgenda, editarAgenda, editarAgendaGeral, ligarGoogleGeral, moverAgenda } from "./actions";

/** Bolinhas de cor para escolher (rádio: funciona até sem JavaScript). */
function EscolherCor({ atual, nome = "cor" }: { atual?: string; nome?: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      {CORES_AGENDA.map(({ cor, nome: rotulo }, i) => (
        <label key={cor} title={rotulo} className="cursor-pointer">
          <input type="radio" name={nome} value={cor} defaultChecked={atual ? atual === cor : i === 0} className="peer sr-only" />
          <span
            className="block h-7 w-7 rounded-full ring-2 ring-transparent ring-offset-2 transition peer-checked:ring-stone-800 peer-focus-visible:ring-stone-400"
            style={{ backgroundColor: cor }}
          />
          <span className="sr-only">{rotulo}</span>
        </label>
      ))}
    </div>
  );
}

const linkConfig = "https://calendar.google.com/calendar/r/settings";
const linkCls = "font-medium text-violeta hover:underline";

/** Explicação completa, em linguagem simples, de como conectar uma agenda do Google. */
function ComoConectar({ botao }: { botao: string }) {
  const passo = "flex flex-col gap-1";
  const titulo = "font-semibold text-stone-800";
  return (
    <div className="flex flex-col gap-5 text-sm text-stone-700">
      <p>O sistema mostra os compromissos de um Google Agenda usando um <b>endereço secreto</b> que o próprio Google dá. É só copiar esse endereço e colar aqui. Leva uns 2 minutos.</p>

      <div className="rounded-lg bg-stone-50 p-4">
        <div className={titulo}>Antes de começar</div>
        <ul className="mt-1.5 list-disc space-y-1 pl-5">
          <li>Faça pelo <b>computador</b>. No aplicativo do celular essa opção não aparece.</li>
          <li>Entre na conta Google (Gmail) <b>da pessoa dona da agenda</b>. Ex.: para a agenda da Andreina, entre no Gmail da Andreina.</li>
          <li>Não precisa deixar a agenda pública nem compartilhar com ninguém.</li>
        </ul>
      </div>

      <ol className="flex flex-col gap-4">
        <li className={passo}>
          <span className={titulo}>1. Abra as configurações do Google Agenda</span>
          <span>Clique aqui: <a href={linkConfig} target="_blank" rel="noreferrer" className={linkCls}>abrir configurações do Google Agenda</a>. Ou, dentro do Google Agenda, clique na <b>engrenagem</b> lá em cima, à direita, e depois em <b>Configurações</b>.</span>
        </li>
        <li className={passo}>
          <span className={titulo}>2. Escolha a agenda</span>
          <span>Na coluna da esquerda, procure o título <b>Configurações das minhas agendas</b> e clique no nome da agenda (normalmente é o nome da pessoa).</span>
        </li>
        <li className={passo}>
          <span className={titulo}>3. Desça até “Integrar agenda”</span>
          <span>Role a página para baixo até a parte <b>Integrar agenda</b>. Ali aparecem vários códigos. O que serve é o último: <b>Endereço secreto no formato iCal</b>.</span>
        </li>
        <li className={passo}>
          <span className={titulo}>4. Copie o endereço secreto</span>
          <span>Clique no botão de <b>copiar</b> ao lado dele (dois quadradinhos). Se aparecer só bolinhas, clique no <b>olho</b> para mostrar e depois copie.</span>
          <span className="text-xs text-stone-500">Ele começa com https://calendar.google.com/calendar/ical/ e termina com basic.ics.</span>
        </li>
        <li className={passo}>
          <span className={titulo}>5. Cole aqui no sistema</span>
          <span>Feche esta explicação, cole o endereço no campo <b>Endereço secreto no formato iCal</b>, escreva o nome, escolha a cor e clique em <b>{botao}</b>. Se estiver certo, os compromissos aparecem na hora.</span>
        </li>
      </ol>

      <div className="rounded-lg bg-stone-50 p-4">
        <div className={titulo}>Não deu certo?</div>
        <ul className="mt-1.5 list-disc space-y-1 pl-5">
          <li><b>Não use</b> o “ID da agenda”, o “Endereço público” nem o link da barra do navegador. Só o <b>Endereço secreto no formato iCal</b> funciona.</li>
          <li>Se o endereço secreto não aparece, a agenda pode ser de outra pessoa (só compartilhada com você). Entre no Gmail do dono dela e faça de novo.</li>
          <li>Em conta de e-mail de empresa (Google Workspace), o administrador pode ter desligado essa opção. Peça para ele liberar.</li>
          <li>Compromisso novo pode levar alguns minutos para aparecer, porque o Google demora um pouco para atualizar.</li>
        </ul>
      </div>

      <p className="text-xs text-stone-500">Cuidado: quem tiver o endereço secreto consegue ver os compromissos. Não mande para fora da empresa. Se ele vazar, no mesmo lugar do Google clique em <b>Redefinir</b> e cole o endereço novo em <b>Configurar agenda</b>.</p>
    </div>
  );
}

/** Passo a passo curto para achar o endereço secreto, com botão para a explicação completa. */
export function ComoPegarLink({ botao }: { botao: string }) {
  return (
    <div className="flex flex-col gap-2 rounded-lg bg-stone-50 p-4">
      <ol className="list-decimal space-y-1.5 pl-4 text-sm text-stone-700">
        <li>No computador, entre no Gmail da pessoa e abra <a href={linkConfig} target="_blank" rel="noreferrer" className={linkCls}>as configurações do Google Agenda</a>.</li>
        <li>Na coluna da esquerda, em <b>Configurações das minhas agendas</b>, clique no nome da agenda.</li>
        <li>Desça até <b>Integrar agenda</b> e copie o <b>Endereço secreto no formato iCal</b>.</li>
        <li>Cole o endereço abaixo e clique em <b>{botao}</b>.</li>
      </ol>
      <div>
        <JanelaBotao rotulo="Como conectar? Ver passo a passo completo" titulo="Como conectar uma agenda nova" descricao="Onde pegar o endereço secreto no Google Agenda e como colar aqui." variante="link" icone={null} largura="md" aviso={null}>
          <ComoConectar botao={botao} />
        </JanelaBotao>
      </div>
    </div>
  );
}

const campoLink = (obrigatorio: boolean) => (
  <input name="url" required={obrigatorio} placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" className={inputCls} autoComplete="off" />
);

/** Nova agenda separada: nome (ex.: Andreina), Google Agenda da pessoa e cor. */
export function AdicionarAgenda({ proximaCor }: { proximaCor?: string }) {
  const [msg, acao, enviando] = useActionState(adicionarAgenda, null);
  return (
    <form action={acao} data-manter-aberta className="flex flex-col gap-4">
      <Campo rotulo="Nome da agenda">
        <input name="nome" required placeholder="Ex.: Andreina" className={inputCls} />
      </Campo>
      <ComoPegarLink botao="Adicionar agenda" />
      <Campo rotulo="Endereço secreto no formato iCal">{campoLink(true)}</Campo>
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-stone-600">Cor</span>
        <EscolherCor atual={proximaCor} />
      </div>
      <Erro mensagem={msg} />
      <div><Botao type="submit" disabled={enviando}>{enviando ? "Conferindo…" : "Adicionar agenda"}</Botao></div>
      <p className="text-xs text-stone-500">Toda a equipe vê essa agenda. O sistema só lê os compromissos, não muda nada no Google.</p>
    </form>
  );
}

/** Liga um Google Agenda da empresa à agenda geral da São João. */
export function LigarGoogleGeral({ proximaCor }: { proximaCor?: string }) {
  const [msg, acao, enviando] = useActionState(ligarGoogleGeral, null);
  return (
    <form action={acao} data-manter-aberta className="flex flex-col gap-4">
      {msg === "ok" && <p className="rounded-lg bg-neon/10 p-3 text-sm text-neon ring-1 ring-neon/30">Agenda ligada. Os compromissos já aparecem na agenda geral.</p>}
      <Campo rotulo="Endereço secreto no formato iCal">{campoLink(true)}</Campo>
      <Campo rotulo="Nome que aparece nos compromissos">
        <input name="nome" required placeholder="Ex.: São João" className={inputCls} />
      </Campo>
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-stone-600">Cor</span>
        <EscolherCor atual={proximaCor} />
      </div>
      <Erro mensagem={msg === "ok" ? null : msg} />
      <div><Botao type="submit" disabled={enviando}>{enviando ? "Conferindo…" : "Ligar agenda"}</Botao></div>
    </form>
  );
}

/** Trocar nome, cor e (se quiser) o endereço do Google de uma agenda. */
export function EditarAgenda({ id, nome, cor, falhou, trocarLink = true }: { id: string; nome: string; cor: string; falhou?: boolean; trocarLink?: boolean }) {
  const [msg, acao, enviando] = useActionState(editarAgenda, null);
  useEffect(() => { if (msg === "ok") avisar("Salvo"); }, [msg]);
  return (
    <form action={acao} data-manter-aberta className="flex flex-col gap-3">
      <input type="hidden" name="id" value={id} />
      <Campo rotulo="Nome da agenda">
        <input name="nome" defaultValue={nome} required className={inputCls} />
      </Campo>
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-stone-600">Cor</span>
        <EscolherCor atual={cor} />
      </div>
      {trocarLink && (
        <Campo rotulo="Trocar o Google Agenda (deixe em branco para manter)">{campoLink(false)}</Campo>
      )}
      {falhou && <p className="text-xs text-rosa">O Google não respondeu essa agenda agora.</p>}
      <Erro mensagem={msg === "ok" ? null : msg} />
      <div><Botao type="submit" variante="secundario" disabled={enviando}>{enviando ? "Salvando…" : "Salvar"}</Botao></div>
    </form>
  );
}

/** Nome e cor da agenda geral da São João (a cor aparece na aba). */
export function EditarAgendaGeral({ nome, cor }: { nome: string; cor: string | null }) {
  const [msg, acao, enviando] = useActionState(editarAgendaGeral, null);
  useEffect(() => { if (msg === "ok") avisar("Salvo"); }, [msg]);
  return (
    <form action={acao} data-manter-aberta className="flex flex-col gap-3">
      <Campo rotulo="Nome da agenda">
        <input name="nome" defaultValue={nome} required className={inputCls} />
      </Campo>
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-stone-600">Cor</span>
        <EscolherCor atual={cor ?? undefined} />
      </div>
      <Erro mensagem={msg === "ok" ? null : msg} />
      <div><Botao type="submit" variante="secundario" disabled={enviando}>{enviando ? "Salvando…" : "Salvar"}</Botao></div>
    </form>
  );
}

/** Lista das abas na ordem em que aparecem, com setas para mudar de lugar. */
export function OrdemDasAgendas({ abas }: { abas: { id: string | null; nome: string; cor: string | null }[] }) {
  const [movendo, iniciar] = useTransition();
  const mover = (id: string | null, passo: -1 | 1) =>
    iniciar(async () => {
      const erro = await moverAgenda(id, passo);
      if (erro) avisar(erro, true);
    });
  const seta = "rounded-md p-1 text-stone-500 hover:bg-stone-100 hover:text-stone-900 disabled:opacity-30 disabled:hover:bg-transparent";
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-stone-600">Ordem das agendas (a primeira fica na frente)</span>
      <ol className={`flex flex-col divide-y divide-stone-100 rounded-lg border border-stone-200 text-sm ${movendo ? "opacity-60" : ""}`}>
        {abas.map((a, i) => (
          <li key={a.id ?? "geral"} className="flex items-center gap-2 px-3 py-2">
            <span className="w-5 text-xs text-stone-400">{i + 1}.</span>
            {a.cor && <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: a.cor }} />}
            <span className="flex-1 font-medium text-stone-800">{a.nome}</span>
            <button type="button" className={seta} disabled={movendo || i === 0} onClick={() => mover(a.id, -1)} title="Subir" aria-label={`Subir ${a.nome}`}>
              <Icone nome="seta" className="h-4 w-4 -rotate-90" />
            </button>
            <button type="button" className={seta} disabled={movendo || i === abas.length - 1} onClick={() => mover(a.id, 1)} title="Descer" aria-label={`Descer ${a.nome}`}>
              <Icone nome="seta" className="h-4 w-4 rotate-90" />
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

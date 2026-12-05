"use client";

import { useActionState, useEffect } from "react";
import { Botao, Campo, Erro, inputCls } from "@/components/ui";
import { avisar } from "@/components/acoes";
import { CORES_AGENDA } from "@/lib/cores-agenda";
import { adicionarAgenda, editarAgenda, ligarGoogleGeral } from "./actions";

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

/** Passo a passo para achar o endereço secreto no Google Agenda. */
export function ComoPegarLink({ botao }: { botao: string }) {
  return (
    <ol className="list-decimal space-y-1.5 rounded-lg bg-stone-50 p-4 pl-8 text-sm text-stone-700">
      <li>No computador, entre no Gmail da pessoa e abra <a href="https://calendar.google.com/calendar/r/settings" target="_blank" rel="noreferrer" className="font-medium text-violeta hover:underline">as configurações do Google Agenda</a>.</li>
      <li>Na coluna da esquerda, em <b>Configurações das minhas agendas</b>, clique no nome da agenda.</li>
      <li>Desça até <b>Integrar agenda</b> e copie o <b>Endereço secreto no formato iCal</b>.</li>
      <li>Cole o endereço abaixo e clique em <b>{botao}</b>.</li>
    </ol>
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

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { baixarAgenda, linkGoogleValido } from "@/lib/ics";
import { CORES_AGENDA, corValida } from "@/lib/cores-agenda";
import { ordenarAbas } from "@/lib/agendas";

const LINK_INVALIDO = "Esse não parece ser o endereço secreto do Google Agenda. Ele começa com https://calendar.google.com/calendar/ical/ e termina com .ics.";
const SEM_RESPOSTA = "O Google não devolveu a agenda com esse endereço. Confira se copiou o “Endereço secreto no formato iCal” inteiro.";

/** Confere o endereço do Google; devolve o endereço limpo ou a mensagem de erro. */
async function conferirLink(form: FormData): Promise<{ url: string } | { erro: string }> {
  const url = linkGoogleValido(String(form.get("url") ?? ""));
  if (!url) return { erro: LINK_INVALIDO };
  if (!(await baixarAgenda(url))) return { erro: SEM_RESPOSTA };
  return { url };
}

/** Nova agenda separada (ex.: Andreina), já ligada ao Google Agenda da pessoa. Abre a agenda criada. */
export async function adicionarAgenda(_: string | null, form: FormData): Promise<string | null> {
  const nome = String(form.get("nome") ?? "").trim();
  if (!nome) return "Dê um nome para a agenda.";
  const link = await conferirLink(form);
  if ("erro" in link) return link.erro;
  const cor = corValida(form.get("cor")) ?? CORES_AGENDA[0].cor;
  const supabase = await createClient();
  const { data, error } = await supabase.from("agendas_google").insert({ nome, url: link.url, cor, geral: false }).select("id").single();
  if (error) return error.message;
  revalidatePath("/agenda");
  redirect(`/agenda?ag=${data.id}`);
}

/** Liga um Google Agenda da empresa à agenda geral da São João. */
export async function ligarGoogleGeral(_: string | null, form: FormData): Promise<string | null> {
  const link = await conferirLink(form);
  if ("erro" in link) return link.erro;
  const nome = String(form.get("nome") ?? "").trim() || "Google Agenda";
  const cor = corValida(form.get("cor")) ?? CORES_AGENDA[0].cor;
  const supabase = await createClient();
  const { error } = await supabase.from("agendas_google").insert({ nome, url: link.url, cor, geral: true });
  if (error) return error.message;
  revalidatePath("/agenda");
  return "ok";
}

/** Troca nome, cor e, se vier, o endereço do Google. */
export async function editarAgenda(_: string | null, form: FormData): Promise<string | null> {
  const nome = String(form.get("nome") ?? "").trim();
  const cor = corValida(form.get("cor"));
  const mudar: Record<string, string> = { ...(nome ? { nome } : {}), ...(cor ? { cor } : {}) };
  if (String(form.get("url") ?? "").trim()) {
    const link = await conferirLink(form);
    if ("erro" in link) return link.erro;
    mudar.url = link.url;
  }
  const supabase = await createClient();
  const { data, error } = await supabase.from("agendas_google").update(mudar).eq("id", String(form.get("id"))).select("id");
  if (error) return error.message;
  if (!data?.length) return "Não foi possível salvar essa agenda.";
  revalidatePath("/agenda");
  return "ok";
}

/** Tira a agenda do sistema (só o administrador ou quem adicionou). Nada muda no Google. */
export async function tirarAgenda(id: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("agendas_google").delete().eq("id", id).select("id");
  if (error) return error.message;
  if (!data?.length) return "Só o administrador ou quem adicionou pode tirar essa agenda.";
  revalidatePath("/agenda");
  return null;
}

/** Troca o nome e a cor da agenda geral da São João. */
export async function editarAgendaGeral(_: string | null, form: FormData): Promise<string | null> {
  const nome = String(form.get("nome") ?? "").trim();
  if (!nome) return "Dê um nome para a agenda.";
  const cor = corValida(form.get("cor"));
  const supabase = await createClient();
  const { data, error } = await supabase.from("agenda_geral").update({ nome, ...(cor ? { cor } : {}) }).eq("id", true).select("id");
  if (error) return error.message;
  if (!data?.length) return "Só quem é do escritório pode mudar essa agenda.";
  revalidatePath("/agenda");
  return "ok";
}

/** Muda uma aba de lugar (passo -1 = para a esquerda, 1 = para a direita). id null = agenda geral. */
export async function moverAgenda(id: string | null, passo: -1 | 1): Promise<string | null> {
  const supabase = await createClient();
  const [{ data: geral }, { data: separadas }] = await Promise.all([
    supabase.from("agenda_geral").select("nome, cor, ordem").maybeSingle(),
    supabase.from("agendas_google").select("id, nome, cor, ordem").eq("geral", false),
  ]);
  const abas = ordenarAbas([{ id: null, nome: geral?.nome ?? "São João", cor: null, ordem: geral?.ordem ?? 0 }, ...(separadas ?? [])]);
  const i = abas.findIndex((a) => a.id === id);
  const j = i + passo;
  if (i < 0 || j < 0 || j >= abas.length) return null;
  [abas[i], abas[j]] = [abas[j], abas[i]];
  // grava a posição de todas, para a ordem ficar fixa
  const resultados = await Promise.all(
    abas.map((a, n) =>
      a.id === null
        ? supabase.from("agenda_geral").update({ ordem: n }).eq("id", true).select("id")
        : supabase.from("agendas_google").update({ ordem: n }).eq("id", a.id).select("id"),
    ),
  );
  const falha = resultados.find((r) => r.error || !r.data?.length);
  revalidatePath("/agenda");
  if (falha) return falha.error?.message ?? "Só quem é do escritório pode mudar a ordem das agendas.";
  return null;
}

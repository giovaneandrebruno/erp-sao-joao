"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { baixarAgenda, linkGoogleValido } from "@/lib/ics";
import { CORES_AGENDA, corValida } from "@/lib/cores-agenda";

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

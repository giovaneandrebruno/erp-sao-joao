"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { texto } from "@/lib/format";
import { exigirAdmin } from "@/lib/perfil";
import { minutosDoTexto } from "@/lib/banco-horas";

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[0-9a-f-]{36}$/i;

/** Data de início do banco de horas e saldo que a pessoa já tinha antes (ex.: "-3h30"). */
export async function salvarBancoHoras(funcionarioId: string, form: FormData) {
  await exigirAdmin();
  const inicio = texto(form, "banco_horas_inicio");
  const saldo = minutosDoTexto(texto(form, "saldo_inicial"));
  if (saldo === null) throw new Error("Saldo inicial inválido. Escreva assim: 5h30 ou -2h15.");
  const supabase = await createClient();
  const { error } = await supabase
    .from("funcionarios")
    .update({ banco_horas_inicio: inicio && DATA.test(inicio) ? inicio : null, banco_horas_saldo_inicial: saldo })
    .eq("id", funcionarioId);
  if (error) throw new Error(error.message);
  revalidatePath("/funcionarios/banco-horas");
}

/** Lançamento de banco de horas: horas a mais (hora extra) ou a menos (folga, saída cedo), com o motivo. */
export async function salvarLancamentoBancoHoras(id: string | null, form: FormData) {
  await exigirAdmin();
  const funcionarioId = texto(form, "funcionario_id") ?? "";
  const dia = texto(form, "dia") ?? "";
  const tipo = texto(form, "tipo");
  const horas = minutosDoTexto((texto(form, "horas") ?? "").replace(/^[-−+]/, ""));
  if (!ID.test(funcionarioId)) throw new Error("Escolha o funcionário.");
  if (!DATA.test(dia)) throw new Error("Informe o dia.");
  if (!horas) throw new Error("Horas inválidas. Escreva assim: 2h30 ou 1,5.");
  const linha = {
    funcionario_id: funcionarioId,
    dia,
    minutos: tipo === "menos" ? -Math.abs(horas) : Math.abs(horas),
    motivo: texto(form, "motivo"),
  };
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("banco_horas_lancamentos").update(linha).eq("id", id)
    : await supabase.from("banco_horas_lancamentos").insert(linha);
  if (error) throw new Error(error.message);
  revalidatePath("/funcionarios/banco-horas");
}

export async function excluirLancamentoBancoHoras(id: string) {
  await exigirAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("banco_horas_lancamentos").delete().eq("id", id);
  if (error) return "Não foi possível excluir o lançamento.";
  revalidatePath("/funcionarios/banco-horas");
  return null;
}

"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { ArrowUp, RotateCcw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";
import type { AssistantProposal } from "@/lib/assistant-actions";
import { AnswerText } from "./answer-text";
import { ProposalCard } from "./proposal-card";

interface Turn {
  role: "user" | "assistant";
  text: string;
  /** For answers: the tools it used, and whether it really answered. */
  toolsUsed?: string[];
  outcome?: "answered" | "refused" | "error";
  /** Changes it prepared; each waits for a confirmation. */
  proposals?: AssistantProposal[];
}

const SUGGESTIONS = ["s1", "s2", "s3", "s4", "s5", "s6"] as const;
/** Earlier turns sent with each question; the server accepts up to 20. */
const MAX_HISTORY = 20;

export function AssistantView({ seed }: { seed?: string }) {
  const trpc = useTRPC();
  const t = useTranslations("assistant");
  const queryClient = useQueryClient();
  const status = useQuery(trpc.assistant.status.queryOptions());
  const [turns, setTurns] = useState<Turn[]>([]);
  // A question another page prepared (e.g. the cancellation letter) starts in the box.
  const [draft, setDraft] = useState(seed ?? "");
  const end = useRef<HTMLDivElement>(null);

  const ask = useMutation(
    trpc.assistant.ask.mutationOptions({
      onSuccess: (r) => {
        setTurns((ts) => [
          ...ts,
          {
            role: "assistant",
            text: r.outcome === "answered" ? r.answer : r.outcome === "refused" ? t("refused") : t("failed"),
            toolsUsed: r.toolsUsed,
            outcome: r.outcome,
            proposals: r.proposals,
          },
        ]);
        queryClient.setQueryData(trpc.assistant.status.queryKey(), (s) => (s ? { ...s, used: r.used } : s));
      },
      onError: (e, vars) => {
        toast.error(e.message);
        // Take the unanswered question back off the list, into the box.
        setTurns((ts) => (ts.at(-1)?.role === "user" ? ts.slice(0, -1) : ts));
        setDraft(vars.question);
      },
    }),
  );

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns, ask.isPending]);

  function send(question: string) {
    const q = question.trim();
    if (!q || ask.isPending) return;
    // Only real answers go back as history; failed turns are left out, pairs kept whole.
    const pairs: Turn[] = [];
    for (let i = 0; i + 1 < turns.length; i += 2) {
      if (turns[i].role === "user" && turns[i + 1]?.outcome === "answered") pairs.push(turns[i], turns[i + 1]);
    }
    const history = pairs.slice(-MAX_HISTORY).map(({ role, text }) => ({ role, text }));
    setTurns((ts) => [...ts, { role: "user", text: q }]);
    setDraft("");
    ask.mutate({ question: q, history });
  }

  const s = status.data;
  const limitReached = !!s && s.limit !== null && s.used >= s.limit;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 page-title">
            <Sparkles className="size-5 text-link" /> {t("title")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        {turns.length > 0 && (
          <Button variant="outline" onClick={() => setTurns([])} disabled={ask.isPending}>
            <RotateCcw /> {t("newChat")}
          </Button>
        )}
      </div>

      {status.isPending ? (
        <Skeleton className="h-40 w-full rounded-2xl" />
      ) : !s?.configured ? (
        <section className="panel p-5">
          <h2 className="font-semibold">{t("offTitle")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("offBody")}</p>
        </section>
      ) : (
        <>
          {turns.length === 0 && (
            <section aria-labelledby="try-h" className="space-y-2">
              <h2 id="try-h" className="text-sm font-semibold">
                {t("tryAsking")}
              </h2>
              <ul className="flex flex-wrap gap-2">
                {SUGGESTIONS.map((k) => (
                  <li key={k}>
                    <button
                      type="button"
                      disabled={limitReached}
                      onClick={() => send(t(k))}
                      className="rounded-full border bg-card px-3 py-1.5 text-left text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
                    >
                      {t(k)}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="space-y-4" aria-live="polite">
            {turns.map((turn, i) => (
              <div key={i} className={cn("flex", turn.role === "user" ? "justify-end" : "justify-start")}>
                <div
                  className={cn(
                    "max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed",
                    turn.role === "user" ? "bg-primary text-primary-foreground" : "border bg-card",
                    turn.outcome && turn.outcome !== "answered" && "text-muted-foreground",
                  )}
                >
                  <p className="sr-only">{turn.role === "user" ? t("you") : t("name")}:</p>
                  {turn.role === "assistant" ? <AnswerText text={turn.text} /> : <p className="whitespace-pre-wrap">{turn.text}</p>}
                  {turn.proposals?.map((p, n) => <ProposalCard key={n} proposal={p} />)}
                  {turn.toolsUsed && turn.toolsUsed.length > 0 && (
                    <p className="mt-2 border-t pt-2 text-xs text-muted-foreground">
                      {t("sources", { list: turn.toolsUsed.map((n) => t(`tool_${n}`)).join(", ") })}
                    </p>
                  )}
                </div>
              </div>
            ))}
            {ask.isPending && (
              <div className="flex justify-start">
                <p className="flex items-center gap-2 rounded-2xl border bg-card px-4 py-3 text-sm text-muted-foreground">
                  <Sparkles className="size-4 animate-pulse text-link" /> {t("thinking")}
                </p>
              </div>
            )}
            <div ref={end} />
          </div>

          {turns.length >= MAX_HISTORY && <p className="text-xs text-muted-foreground">{t("longChat")}</p>}

          {limitReached ? (
            <p className="rounded-2xl border border-line bg-butter px-4 py-3 text-sm text-ink">
              {t("limitReached", { limit: s.limit! })}{" "}
              <Link href="/settings/billing" className="font-medium underline-offset-4 hover:underline">
                {t("seePlans")}
              </Link>
            </p>
          ) : (
            <form
              className="sticky bottom-20 flex items-end gap-2 rounded-2xl border bg-card p-2 md:bottom-4"
              onSubmit={(e) => {
                e.preventDefault();
                send(draft);
              }}
            >
              <Textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    send(draft);
                  }
                }}
                placeholder={t("placeholder")}
                aria-label={t("inputLabel")}
                maxLength={2000}
                rows={1}
                className="max-h-40 min-h-10 flex-1 resize-none border-0 bg-transparent shadow-none focus-visible:ring-0"
              />
              <Button type="submit" size="icon" disabled={!draft.trim() || ask.isPending} aria-label={t("send")}>
                <ArrowUp />
              </Button>
            </form>
          )}

          <div className="space-y-1 text-xs text-muted-foreground">
            {s.limit !== null && <p>{t("usage", { used: s.used, limit: s.limit })}</p>}
            <p>{t("check")}</p>
            <p>{t("privacy")}</p>
          </div>
        </>
      )}
    </div>
  );
}

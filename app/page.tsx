"use client";

import Link from "next/link";
import { useState } from "react";
import { getSessionUser } from "@/lib/auth";

export default function Home() {
  const [userName] = useState<string | null>(() => getSessionUser()?.name ?? null);

  return (
    <main className="min-h-screen px-4 py-12 text-slate-100">
      <div className="mx-auto flex w-full max-w-5xl flex-col items-center gap-10 text-center">
        <div className="rounded-full border border-cyan-400/40 bg-cyan-400/10 px-4 py-1 text-xs tracking-[0.24em] text-cyan-200">
          LIVE TETRIS
        </div>

        <h1 className="max-w-4xl text-4xl font-black tracking-tight text-white sm:text-6xl">
          Tetris Arena
        </h1>

        <p className="max-w-3xl text-lg text-slate-200">
          Play solo or with friends in live multiplayer.
          <br className="hidden sm:block" />
          <span className="text-cyan-200">Ганцаараа эсвэл найзуудтайгаа тоглоорой.</span>
        </p>

        <section className="glass w-full max-w-3xl rounded-2xl p-6 sm:p-8">
          {userName ? (
            <>
              <p className="text-sm text-emerald-300">Signed in as {userName} | Тавтай морил</p>
              <div className="mt-5">
                <Link
                  href="/game"
                  className="btn-soft inline-flex w-full items-center justify-center rounded-lg bg-emerald-400 px-5 py-3 font-semibold text-slate-950 sm:w-auto"
                >
                  Continue to Game | Тоглоом руу
                </Link>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm text-slate-300">Create an account or log in to play. | Нэвтэрч тоглоно уу.</p>
              <div className="mt-5 flex w-full flex-col gap-3 sm:flex-row sm:justify-center">
              <Link
                href="/login"
                className="btn-soft rounded-lg bg-cyan-300 px-5 py-3 font-semibold text-slate-950"
              >
                Login | Нэвтрэх
              </Link>
              <Link
                href="/signup"
                className="btn-soft rounded-lg border border-cyan-200/40 bg-cyan-500/10 px-5 py-3 font-semibold text-cyan-100"
              >
                Sign Up | Бүртгүүлэх
              </Link>
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getSessionUser, logoutUser, type SessionUser } from "@/lib/auth";

export default function GameModePage() {
  const router = useRouter();
  const [user] = useState<SessionUser | null>(() => getSessionUser());

  useEffect(() => {
    if (!user) {
      router.replace("/login");
    }
  }, [router, user]);

  if (!user) {
    return <main className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-200">Loading...</main>;
  }

  return (
    <main className="min-h-screen px-4 py-10 text-slate-100">
      <div className="glass mx-auto w-full max-w-3xl rounded-2xl p-6">
        <div className="mb-6 flex items-center justify-between">
          <p className="text-sm text-slate-200">Player: {user.name} | Тоглогч</p>
          <div className="flex gap-2">
            <Link href="/" className="btn-soft rounded-md border border-cyan-200/30 bg-cyan-500/10 px-3 py-1 text-sm text-cyan-100">
              Home | Нүүр
            </Link>
            <button
              type="button"
              onClick={() => {
                logoutUser();
                router.push("/");
              }}
              className="btn-soft rounded-md bg-rose-500 px-3 py-1 text-sm font-medium text-white"
            >
              Logout | Гарах
            </button>
          </div>
        </div>

        <h1 className="text-3xl font-bold">Choose Mode | Горим сонгох</h1>
        <p className="mt-2 text-slate-300">Single Player or Multiplayer (up to 4 players with Socket.IO). | Нэг эсвэл олон тоглогч.</p>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <Link href="/game/single" className="btn-soft rounded-lg bg-emerald-400 px-4 py-3 text-center font-semibold text-slate-950">
            Single Player | Ганцаар
          </Link>
          <Link href="/game/multi" className="btn-soft rounded-lg bg-cyan-300 px-4 py-3 text-center font-semibold text-slate-950">
            Multiplayer | Олуулаа
          </Link>
        </div>
      </div>
    </main>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { TetrisGame } from "@/components/TetrisGame";
import { getSessionUser, logoutUser, type SessionUser } from "@/lib/auth";

export default function SinglePlayerPage() {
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
    <main className="min-h-screen px-4 py-8 text-slate-100">
      <div className="mx-auto mb-4 flex w-full max-w-4xl items-center justify-between">
        <div className="text-sm text-slate-200">Player: {user.name} | Single Player | Ганцаар</div>
        <div className="flex gap-2">
          <Link href="/game" className="btn-soft rounded-md border border-cyan-200/30 bg-cyan-500/10 px-3 py-1 text-sm text-cyan-100">
            Modes | Горим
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

      <TetrisGame enabled extras pausable />
    </main>
  );
}

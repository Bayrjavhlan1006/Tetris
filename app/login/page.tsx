"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { getSessionUser, loginUser } from "@/lib/auth";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (getSessionUser()) {
      router.replace("/game");
    }
  }, [router]);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    const result = loginUser(email, password);
    if (!result.ok) {
      setError(result.error ?? "Login failed.");
      return;
    }

    router.push("/game");
  };

  return (
    <main className="min-h-screen px-4 py-10 text-slate-100">
      <div className="glass mx-auto w-full max-w-md rounded-2xl p-6">
        <h1 className="text-3xl font-bold">Login | Нэвтрэх</h1>
        <p className="mt-1 text-sm text-slate-300">Sign in to play Tetris. | Тетрис тоглохын тулд нэвтэрнэ үү.</p>

        <form className="mt-6 flex flex-col gap-4" onSubmit={onSubmit}>
          <label className="text-sm text-slate-200">
            Email | И-мэйл
            <input
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-1 w-full rounded-md border border-cyan-200/25 bg-slate-900/70 px-3 py-2 outline-none ring-cyan-300/60 focus:ring"
            />
          </label>

          <label className="text-sm text-slate-200">
            Password | Нууц үг
            <input
              type="password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1 w-full rounded-md border border-cyan-200/25 bg-slate-900/70 px-3 py-2 outline-none ring-cyan-300/60 focus:ring"
            />
          </label>

          {error ? <p className="text-sm text-red-300">{error}</p> : null}

          <button
            type="submit"
            className="btn-soft rounded-md bg-cyan-300 px-4 py-2 font-semibold text-slate-950"
          >
            Login | Нэвтрэх
          </button>
        </form>

        <p className="mt-4 text-sm text-slate-300">
          Need an account? | Бүртгэлгүй юу?{" "}
          <Link href="/signup" className="text-cyan-200 hover:text-cyan-100">
            Sign up | Бүртгүүлэх
          </Link>
        </p>
      </div>
    </main>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { Field } from "@/components/ui";
import { authClient } from "@/lib/auth-client";
import { fullLoad } from "@/lib/full-load";

export function AuthForm({ mode, signupOpen }: { mode: "login" | "signup"; signupOpen: boolean }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const signup = mode === "signup";

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const get = (key: string) => String(form.get(key) ?? "");
    setBusy(true);
    setError("");
    try {
      const email = get("email").trim();
      const password = get("password");
      const { error } = signup
        ? await authClient.signUp.email({ name: get("name").trim(), email, password })
        : await authClient.signIn.email({ email, password });
      if (!error) return fullLoad("/today");
      setError(
        error.status === 429
          ? "Too many tries. Wait a minute, then try again."
          : (error.message ?? "That didn't work. Try again."),
      );
    } catch {
      setError("Couldn't reach the server. Check that it is running.");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <h1 className="h1">{signup ? "Create your account" : "Sign in"}</h1>
      {signup && (
        <Field label="Name">
          <input className="input" name="name" autoComplete="name" required maxLength={80} autoFocus />
        </Field>
      )}
      <Field label="Email">
        <input className="input" name="email" type="email" autoComplete="email" required maxLength={200} autoFocus={!signup} />
      </Field>
      <Field label="Password" hint={signup ? "At least 10 characters." : undefined}>
        <input
          className="input"
          name="password"
          type="password"
          autoComplete={signup ? "new-password" : "current-password"}
          required
          minLength={signup ? 10 : undefined}
          maxLength={128}
        />
      </Field>
      {error && <p role="alert" className="font-medium text-clay">{error}</p>}
      <button className="btn btn-main w-full" disabled={busy}>
        {busy ? "One moment…" : signup ? "Create account" : "Sign in"}
      </button>
      {signup ? (
        <p className="text-soft">Already have an account? <Link className="link text-ink" href="/login">Sign in</Link></p>
      ) : (
        signupOpen && <p className="text-soft">New here? <Link className="link text-ink" href="/signup">Create an account</Link></p>
      )}
    </form>
  );
}

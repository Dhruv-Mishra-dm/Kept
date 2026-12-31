import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, signupOpen } from "@/lib/auth";
import { AuthForm } from "../auth-form";

export const metadata: Metadata = { title: "Create an account" };

export default async function SignupPage() {
  if (await auth.api.getSession({ headers: await headers() })) redirect("/today");
  if (signupOpen) return <AuthForm mode="signup" signupOpen />;
  return (
    <>
      <h1 className="h1">New accounts are closed</h1>
      <p className="mt-2 text-soft">Whoever runs this copy has turned sign-up off.</p>
      <Link className="btn mt-4" href="/login">Go to sign in</Link>
    </>
  );
}

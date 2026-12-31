import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { auth, signupOpen } from "@/lib/auth";
import { AuthForm } from "../auth-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await auth.api.getSession({ headers: await headers() })) redirect("/today");
  if (signupOpen && (await db.$count(schema.user)) === 0) redirect("/signup"); // nobody could sign in yet
  return <AuthForm mode="login" signupOpen={signupOpen} />;
}

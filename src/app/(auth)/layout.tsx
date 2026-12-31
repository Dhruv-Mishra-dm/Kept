import { APP_NAME } from "@/lib/app";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <header className="flex flex-col justify-between gap-10 bg-shell px-6 py-6 text-shell-ink md:px-12 md:py-10">
        <p className="text-lg font-bold">{APP_NAME}</p>
        <div className="max-w-md md:pb-16">
          <p className="text-3xl leading-tight font-bold tracking-tight text-balance md:text-4xl">Say what today is for. See if you kept it.</p>
          <p className="mt-4 text-base text-shell-soft">
            Pick up to three tasks that matter, commit, and get a score you can take apart line by line.
          </p>
        </div>
      </header>
      <main className="flex items-center px-6 py-10 md:px-16">
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </div>
  );
}

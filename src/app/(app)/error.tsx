"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="h1">This page couldn&rsquo;t load</h1>
      <p className="mt-2 text-soft">Your data is safe. Try again, and if it keeps happening, look at the server&rsquo;s log.</p>
      <button className="btn btn-main mt-5" onClick={reset}>Try again</button>
    </div>
  );
}

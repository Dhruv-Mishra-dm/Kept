import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="h1">Nothing here</h1>
      <p className="mt-2 text-soft">It may have been deleted.</p>
      <Link href="/today" className="btn btn-main mt-5">Go to Today</Link>
    </div>
  );
}

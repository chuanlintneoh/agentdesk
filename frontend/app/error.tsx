"use client";

import { useEffect } from "react";
import { SiteHeader } from "@/components/site-header";

export default function PageError({ error, unstable_retry }: { error: Error; unstable_retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <main>
      <div className="column pb-8">
        <SiteHeader connected={null} />
      </div>
      <div className="sign" data-failed data-framed>
        <div className="column pt-12 pb-14" role="alert">
          <h1 className="lead" data-size="long">
            This page broke.
          </h1>
          <p className="mt-6 max-w-[38em] text-sign">
            Your question is fine. The page itself has a fault, and the browser’s console has the details.
          </p>
          <button type="button" onClick={unstable_retry} className="text-link mt-6 text-sign font-bold">
            Start again
          </button>
        </div>
      </div>
    </main>
  );
}

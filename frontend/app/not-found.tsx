import Link from "next/link";
import { RouteGlyph } from "@/components/route-glyph";
import { SiteHeader } from "@/components/site-header";

export default function NotFound() {
  return (
    <main>
      <div className="column pb-8">
        <SiteHeader connected={null} />
      </div>
      <div className="sign" data-failed data-framed>
        <div className="column pt-14 pb-14">
          <RouteGlyph route={[[{ place: "documents", state: "nothing" }]]} end="buffer" className="mb-10 h-auto w-full max-w-[440px]" />
          <h1 className="lead" data-size="long">
            There is no page here.
          </h1>
          <p className="mt-6 text-sign">
            <Link href="/" className="text-link font-bold">
              Go to AgentDesk
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}

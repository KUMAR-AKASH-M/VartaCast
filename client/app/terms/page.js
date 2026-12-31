import Link from "next/link";

export const metadata = {
  title: "Terms — VartaCast Studio",
  description: "Basic terms for using VartaCast Studio.",
};

export default function TermsPage() {
  return (
    <div className="vc-light flex-1 w-full py-14 px-6">
      <div className="max-w-3xl mx-auto space-y-8">
        <div>
          <Link
            href="/"
            className="text-sm font-medium inline-flex items-center min-h-[44px] text-[#B3341E] hover:text-[#B3341E] transition-colors"
          >
            ← Back to VartaCast
          </Link>
          <h1 className="text-3xl font-bold text-white mt-4">Terms</h1>
          <p className="text-base text-gray-300 mt-2 leading-relaxed">
            Summary of how studios, recordings, and links work in VartaCast.
          </p>
        </div>

        <div className="space-y-6 bg-gray-900/80 border border-white/15 rounded-2xl p-6 sm:p-8 text-base text-gray-200 leading-relaxed">
          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">No paid plans</h2>
            <p>
              VartaCast has no paid plans, subscriptions, or payment card collection.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">Studio rooms &amp; links</h2>
            <p>
              Hosts are responsible for the studio rooms they create and the guest invite or
              7-day episode share links they issue. Hosts can turn off active guest or share links
              and delete recordings from their library at any time.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">Recordings ownership</h2>
            <p>
              Finished recordings belong to the signed-in creator account associated with each
              track and remain in the Recordings Library until deleted by that owner.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

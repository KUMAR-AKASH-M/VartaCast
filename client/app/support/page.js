import Link from "next/link";

export const metadata = {
  title: "Support — VartaCast Studio",
  description: "How to get help or report an issue with VartaCast Studio.",
};

export default function SupportPage() {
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
          <h1 className="text-3xl font-bold text-white mt-4">Support</h1>
          <p className="text-base text-gray-300 mt-2 leading-relaxed">
            VartaCast is a solo project, and support replies come directly from the developer.
          </p>
        </div>

        <div className="space-y-6 bg-gray-900/80 border border-white/15 rounded-2xl p-6 sm:p-8 text-base text-gray-200 leading-relaxed">
          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">Start with the FAQ</h2>
            <p>
              Answers about downloads, 7-day links, guest entry, and server storage are in the{" "}
              <Link href="/#faq" className="text-[#B3341E] hover:text-[#B3341E] underline">
                Frequently asked questions
              </Link>{" "}
              section on the home page.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">Contact</h2>
            <p>
              The fastest way to reach the developer is a GitHub issue on the{" "}
              <a
                href="https://github.com/KUMAR-AKASH-M/VartaCast/issues"
                className="text-[#B3341E] hover:text-[#B3341E] underline"
              >
                VartaCast repository
              </a>
              . Open an issue with the details below and it will be picked up from there.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">What to include when reporting a problem</h2>
            <p>When sharing an issue, include these four details so it can be reproduced:</p>
            <ul className="list-disc pl-5 space-y-1.5 text-gray-200">
              <li>What you were doing (creating a studio, joining via invite, recording, or exporting).</li>
              <li>What you expected to happen.</li>
              <li>What actually happened (including any error message shown on screen).</li>
              <li>Your browser and device (for example Chrome on Windows, Safari on iPhone).</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

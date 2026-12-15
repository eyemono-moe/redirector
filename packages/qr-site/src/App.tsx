import { Notice, QrStudio, Section } from "qr-studio";
import { useState } from "react";
import { type ParsedUrl, parseUrl } from "./lib/parse-url";

/** 入力がまだ使えない間、プレビューに使うURL */
const SAMPLE_URL = "https://qr.eyemono.moe/";

/** これより長いURLでは、QRコードを大きくしないと文字がきれいに出ない (実測による目安) */
const LONG_URL_LENGTH = 36;

const ERROR_MESSAGES = {
	empty: undefined,
	invalid: "Enter a web address such as https://example.com/.",
	fragment:
		"URLs with “#” cannot be used, because the design is stored after the “#”. Remove it and everything after it.",
} satisfies Record<
	Extract<ParsedUrl, { ok: false }>["reason"],
	string | undefined
>;

export default function App() {
	const [input, setInput] = useState("");
	const parsed = parseUrl(input);
	const error = parsed.ok ? undefined : ERROR_MESSAGES[parsed.reason];

	return (
		<div className="min-h-screen bg-gray-50">
			<header className="bg-white shadow-sm border-b border-gray-200">
				<div className="max-w-1200px mx-auto px-4 py-3 sm:px-8 sm:py-4">
					<h1 className="text-2xl font-bold text-gray-900">QR Studio</h1>
					<p className="text-sm text-gray-600 mt-1">
						Draw text and pixel art inside a QR code, without breaking it.
					</p>
				</div>
			</header>
			<main className="max-w-1200px mx-auto p-4 sm:p-8">
				<QrStudio
					url={parsed.ok ? parsed.url : SAMPLE_URL}
					fileName={parsed.ok ? parsed.hostname : "sample"}
					initialText="hello!"
					canExport={parsed.ok}
				>
					<Section title="URL">
						<input
							type="text"
							inputMode="url"
							autoComplete="url"
							autoCapitalize="none"
							spellCheck={false}
							aria-label="URL"
							aria-invalid={error !== undefined}
							aria-describedby="url-note"
							placeholder="https://example.com/"
							value={input}
							onChange={(e) => setInput(e.target.value)}
							className="w-full px-3 py-2 border border-gray-300 rounded-md bg-white font-mono text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
						/>
						<p className="text-sm text-gray-600">
							Your URL and design stay in your browser.{" "}
							<TextLink href="#privacy">Privacy</TextLink>
						</p>
						<div id="url-note" className="space-y-4">
							{error && <Notice tone="error">{error}</Notice>}
							{!parsed.ok && (
								<p className="text-sm text-gray-600">
									Enter your URL to export the QR code. Until then, the preview
									links to this site.
								</p>
							)}
							{parsed.ok && parsed.url.length > LONG_URL_LENGTH && (
								<Notice tone="warning">
									This URL is long ({parsed.url.length} characters), so the
									design may come out small or rough. A URL of {LONG_URL_LENGTH}{" "}
									characters or fewer, such as one from a URL shortener, works
									better.
								</Notice>
							)}
							<p className="text-xs text-gray-500">
								The QR code adds “#” and digits to the end of your URL to draw
								the design. Most pages ignore them, but some web apps use “#”
								themselves. Scan the code and check that your page opens before
								you print it.
							</p>
						</div>
					</Section>
				</QrStudio>
				<Privacy />
			</main>
			<footer className="max-w-1200px mx-auto px-4 pb-8 sm:px-8 text-xs text-gray-500 space-y-2">
				<p>
					Based on{" "}
					<TextLink href="https://research.swtch.com/qart">QArt Codes</TextLink>{" "}
					by Russ Cox. QR Code is a registered trademark of DENSO WAVE
					INCORPORATED.
				</p>
				<p className="flex flex-wrap gap-4">
					<TextLink href="#privacy">Privacy</TextLink>
					<TextLink href="https://github.com/eyemono-moe/redirector">
						Source code
					</TextLink>
					<TextLink href="/third-party-licenses.txt">
						Third-party licenses
					</TextLink>
				</p>
			</footer>
		</div>
	);
}

function Privacy() {
	return (
		<div id="privacy" className="mt-4 sm:mt-6">
			<Section title="Privacy">
				<ul className="list-disc pl-5 space-y-2 text-sm text-gray-600">
					<li>
						QR codes are created entirely in your browser. The URL, text and
						pixel art you enter are never sent to a server.
					</li>
					<li>
						This site has no analytics, ads or accounts. It does not save what
						you enter, so your design is gone when you close or reload the page.
					</li>
					<li>
						The QR code opens your URL directly. This site is not involved when
						someone scans it and cannot track scans.
					</li>
					<li>
						The site is hosted on Cloudflare. Like any web host, Cloudflare
						processes basic request data, such as your IP address and browser
						type, to deliver and protect the pages. See the{" "}
						<TextLink href="https://www.cloudflare.com/privacypolicy/">
							Cloudflare Privacy Policy
						</TextLink>
						.
					</li>
				</ul>
				<p className="text-sm text-gray-600">
					Questions? Open an issue on{" "}
					<TextLink href="https://github.com/eyemono-moe/redirector/issues">
						GitHub
					</TextLink>
					.
				</p>
			</Section>
		</div>
	);
}

function TextLink({ href, children }: { href: string; children: string }) {
	return (
		<a href={href} className="underline hover:text-gray-700">
			{children}
		</a>
	);
}

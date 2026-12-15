import { useQuery } from "@tanstack/react-query";
import { Notice, QrStudio, Section } from "qr-studio";
import { Link, useParams } from "react-router-dom";
import { SessionExpiredError } from "../api/client";
import { fetchRedirects } from "../api/redirects";
import { SessionExpired } from "../components/SessionExpired";
import { isPrivateUrl, shortUrl } from "../lib/public-url";

export default function QrStudioPage() {
	const { id = "" } = useParams();
	return (
		<div className="min-h-screen bg-gray-50">
			<header className="bg-white shadow-sm border-b border-gray-200">
				<div className="max-w-1200px mx-auto px-4 py-2 sm:px-8 sm:py-4">
					<Link to="/" className="text-sm text-blue-600 hover:underline">
						← Redirects
					</Link>
					<h1 className="text-2xl font-bold text-gray-900">QR Studio</h1>
				</div>
			</header>
			<main className="max-w-1200px mx-auto p-4 sm:p-8">
				<Content id={id} />
			</main>
		</div>
	);
}

function Content({ id }: { id: string }) {
	const {
		data: redirects,
		isPending,
		error,
	} = useQuery({ queryKey: ["redirects"], queryFn: fetchRedirects });

	if (isPending) return <p>Loading...</p>;
	// 再取得に失敗しても、取得済みの一覧があれば編集を続けられるようにする
	if (!redirects && error instanceof SessionExpiredError) {
		return <SessionExpired />;
	}
	if (!redirects) return <p role="alert">Error: {error?.message}</p>;
	if (!redirects.some((redirect) => redirect.id === id)) {
		return <p role="alert">Redirect “{id}” was not found.</p>;
	}
	if (id === "admin") {
		return (
			<p role="alert">
				“admin” is reserved for this dashboard and does not redirect, so a QR
				code cannot be created for it.
			</p>
		);
	}

	const url = shortUrl(id);
	const isPrivate = isPrivateUrl(url);
	return (
		<QrStudio
			key={id}
			url={url}
			fileName={id}
			initialText={id}
			canExport={!isPrivate}
		>
			<Section title="Short URL">
				<p className="font-mono text-sm text-blue-600 font-medium break-all">
					{url}
				</p>
				{isPrivate && (
					<Notice tone="warning">
						This URL only works on your network, so the QR code cannot be
						exported. Set VITE_PUBLIC_ORIGIN to use the public URL.
					</Notice>
				)}
				<p className="text-xs text-gray-500">
					The QR code adds digits after “#” to draw the design. Browsers pass
					them on to the destination page. If that is a problem, end the
					destination URL with “#”.
				</p>
			</Section>
		</QrStudio>
	);
}

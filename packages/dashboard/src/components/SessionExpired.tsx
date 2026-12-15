export function SessionExpired() {
	return (
		<div
			role="alert"
			className="p-4 bg-yellow-50 border border-yellow-200 rounded-md flex items-center justify-between gap-4"
		>
			<p className="text-sm text-yellow-800">
				Your session has expired. Sign in again to continue.
			</p>
			{/* 画面遷移であればAccessがログイン画面へ誘導し、ログイン後に戻ってくる */}
			<button
				type="button"
				onClick={() => window.location.reload()}
				className="px-3 py-1 bg-blue-500 text-white rounded hover:bg-blue-600 transition-colors text-sm flex-shrink-0"
			>
				Sign in again
			</button>
		</div>
	);
}

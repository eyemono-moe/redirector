import { Component, type ReactNode } from "react";

/**
 * 遅延読み込みするページの、読み込みや表示の失敗を受け止める。
 *
 * React.lazy は失敗した import を保持するため、stateを戻しても復帰できない。
 * 新しいデプロイで古いファイルが消えた場合にも対応できるよう、ページごと再読み込みする。
 */
export class PageErrorBoundary extends Component<
	{ children: ReactNode },
	{ failed: boolean }
> {
	state = { failed: false };

	static getDerivedStateFromError() {
		return { failed: true };
	}

	render() {
		if (!this.state.failed) return this.props.children;
		return (
			<div role="alert" className="p-8 space-y-4">
				<p>
					Failed to open this page. The dashboard may have been updated, or you
					may be offline.
				</p>
				<button
					type="button"
					onClick={() => window.location.reload()}
					className="px-3 py-2 text-sm bg-blue-500 text-white rounded-md hover:bg-blue-600 transition-colors"
				>
					Reload
				</button>
			</div>
		);
	}
}

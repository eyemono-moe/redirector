import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { PageErrorBoundary } from "./components/PageErrorBoundary";
import Dashboard from "./pages/Dashboard";

const QrStudioPage = lazy(() => import("./pages/QrStudioPage"));

export default function App() {
	return (
		<BrowserRouter basename="/admin">
			<Routes>
				<Route path="/" element={<Dashboard />} />
				<Route
					path="/qr/:id"
					element={
						<PageErrorBoundary>
							<Suspense fallback={<div className="p-8">Loading...</div>}>
								<QrStudioPage />
							</Suspense>
						</PageErrorBoundary>
					}
				/>
			</Routes>
		</BrowserRouter>
	);
}

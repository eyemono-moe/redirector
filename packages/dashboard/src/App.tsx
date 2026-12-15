import { RedirectToSignIn, SignedIn, SignedOut } from "@clerk/clerk-react";
import { lazy, Suspense } from "react";
import { BrowserRouter, Outlet, Route, Routes } from "react-router-dom";
import { PageErrorBoundary } from "./components/PageErrorBoundary";
import Dashboard from "./pages/Dashboard";

const QrStudioPage = lazy(() => import("./pages/QrStudioPage"));

function RequireSignIn() {
	return (
		<>
			<SignedIn>
				<Outlet />
			</SignedIn>
			<SignedOut>
				<RedirectToSignIn />
			</SignedOut>
		</>
	);
}

export default function App() {
	return (
		<BrowserRouter basename="/admin">
			<Routes>
				<Route element={<RequireSignIn />}>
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
				</Route>
			</Routes>
		</BrowserRouter>
	);
}

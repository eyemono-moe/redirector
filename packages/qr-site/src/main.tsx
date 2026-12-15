import React from "react";
import ReactDOM from "react-dom/client";
import "virtual:uno.css";
import App from "./App";

// biome-ignore lint/style/noNonNullAssertion: div#root exists in index.html
ReactDOM.createRoot(document.getElementById("root")!).render(
	<React.StrictMode>
		<App />
	</React.StrictMode>,
);

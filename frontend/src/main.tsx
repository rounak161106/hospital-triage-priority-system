import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { RemoteController } from "./components/RemoteController";
import "./styles/tokens.css";
import "./styles/app.css";
import "./styles/remote.css";

const isRemoteRoute =
  typeof window !== "undefined" &&
  window.location.pathname.replace(/\/+$/, "") === "/remote";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {isRemoteRoute ? <RemoteController /> : <App />}
  </StrictMode>,
);

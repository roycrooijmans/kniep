import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.js";
import "./index.css";

// Through Home Assistant's Ingress panel this app is served from a
// per-install sub-path (e.g. /api/hassio_ingress/<token>/) instead of from
// the server root, and that prefix isn't known at build time. Strip
// whichever of our own top-level routes the current URL ends with, so
// whatever is left over is the install's own base path -- "/" at the
// directly-exposed port, the ingress prefix when opened through HA.
const topLevelRoutes = ["/budget", "/transacties", "/inzicht", "/instellingen"];
const matchedRoute = topLevelRoutes.find((route) => location.pathname.endsWith(route));
const basename = matchedRoute
  ? location.pathname.slice(0, -matchedRoute.length)
  : location.pathname.replace(/\/$/, "");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter basename={basename}>
      <App />
    </BrowserRouter>
  </StrictMode>
);

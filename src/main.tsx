import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@ingka/base/dist/style.css";
import "@ingka/variables/dist/style.css";
import "@ingka/text/dist/style.css";
import "@ingka/button/dist/style.css";
import "./index.css";
import App from "./App.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./fonts";
import "@design/tokens.css";
import "./styles/look.css";
import "./index.css";
import "./styles/app.css";
import "./styles/library.css";
import "./styles/chapter.css";
import "./styles/practice.css";
import "./styles/ask.css";
import "./styles/you.css";
import "./styles/voice.css";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

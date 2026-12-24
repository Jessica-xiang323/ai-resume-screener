import "./styles/app.css";
import "@astryxdesign/core/reset.css";
import "@astryxdesign/core/astryx.css";
import "./styles/workspace.css";
import React from "react";
import ReactDOM from "react-dom/client";
import { HashRouter } from "react-router-dom";
import { Theme } from "@astryxdesign/core/theme";
import { defaultThemeSlug, themeModes, themes } from "./astryx-themes";
import App from "./App";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Theme theme={themes[defaultThemeSlug]} mode={themeModes[defaultThemeSlug] ?? "light"}>
      <HashRouter>
        <App />
      </HashRouter>
    </Theme>
  </React.StrictMode>,
);

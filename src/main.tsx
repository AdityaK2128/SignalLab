import React from "react";
import ReactDOM from "react-dom/client";
import { HashRouter } from "react-router-dom";
import App from "./App";
import "./index.css";
import "./motion.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {/* HashRouter keeps deep links (e.g. #/lesson/beamforming) working on
        GitHub Pages, which has no server to handle client-side routes. */}
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>
);

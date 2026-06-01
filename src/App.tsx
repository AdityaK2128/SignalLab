import { Suspense } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { Layout } from "./components/Layout";
import { ReadingProgress } from "./components/ReadingProgress";
import { useScrollReveal } from "./hooks/useReveal";
import Home from "./pages/Home";
import LessonPage from "./pages/LessonPage";
import "./app.css";

export default function App() {
  const location = useLocation();
  // Re-run the reveal scan whenever the route changes (lazy lessons mount async,
  // but the hook also watches the DOM, so this is just the kick-off).
  useScrollReveal([location.pathname]);

  return (
    <Layout>
      <ReadingProgress />
      <Suspense fallback={<LoadingTrace />}>
        <Routes location={location}>
          <Route path="/" element={<Home />} />
          <Route path="/lesson/:slug" element={<LessonPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </Layout>
  );
}

function LoadingTrace() {
  return (
    <div className="loading-trace">
      <div className="loading-dot" />
      <span>acquiring signal…</span>
    </div>
  );
}

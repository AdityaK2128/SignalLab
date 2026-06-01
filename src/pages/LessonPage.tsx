import { useParams, Link, Navigate } from "react-router-dom";
import { findLesson, neighbors, PARTS } from "../data/curriculum";
import "./lesson.css";

export default function LessonPage() {
  const { slug = "" } = useParams();
  const lesson = findLesson(slug);
  if (!lesson) return <Navigate to="/" replace />;

  const { prev, next } = neighbors(slug);
  const part = PARTS.find((p) => p.id === lesson.partId);
  const Component = lesson.component;

  return (
    <article className="lesson">
      <div className="container">
        <div className="lesson-top">
          <Link to="/" className="crumb">
            Overview
          </Link>
          <span className="crumb-sep">/</span>
          <span className="crumb" style={{ color: part?.accent }}>
            {lesson.partTitle}
          </span>
        </div>
        <header className="lesson-header">
          <span
            className="lesson-index mono"
            style={{ color: part?.accent }}
          >
            Lesson {String(lesson.index + 1).padStart(2, "0")}
          </span>
          <h1 className="lesson-title">{lesson.title}</h1>
          <p className="lesson-blurb">{lesson.blurb}</p>
        </header>

        <div className="lesson-body">
          <Component />
        </div>

        <nav className="lesson-nav">
          {prev ? (
            <Link to={`/lesson/${prev.slug}`} className="lesson-nav-card prev">
              <span className="lesson-nav-dir">← Previous</span>
              <span className="lesson-nav-title">{prev.title}</span>
            </Link>
          ) : (
            <span />
          )}
          {next ? (
            <Link to={`/lesson/${next.slug}`} className="lesson-nav-card next">
              <span className="lesson-nav-dir">Next →</span>
              <span className="lesson-nav-title">{next.title}</span>
            </Link>
          ) : (
            <Link to="/" className="lesson-nav-card next">
              <span className="lesson-nav-dir">Done →</span>
              <span className="lesson-nav-title">Back to overview</span>
            </Link>
          )}
        </nav>
      </div>
    </article>
  );
}

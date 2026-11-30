import { useEffect } from 'react';
import { useRoute } from './ui/shared/hooks';
import { firebaseConfigured } from './data/firebase';
import { setAILogSink } from './ai/hybrid';
import { store } from './data/localStore';
import { Sidebar } from './ui/shell/Sidebar';
import { HomePage } from './ui/home/HomePage';
import { LandingPage } from './ui/landing/LandingPage';
import { NewTestPage } from './ui/setup/NewTestPage';
import { TestPage } from './ui/test/TestPage';
import { ReviewPage } from './ui/review/ReviewPage';
import { LessonPlanPage } from './ui/test/LessonPlanPage';
import { TypeAnswersPage } from './ui/test/TypeAnswersPage';
import { AIPage } from './ui/shell/AIPage';
import { SchoolPage } from './ui/school/SchoolPage';
import { StudentsPage } from './ui/students/StudentsPage';
import { StudentProfilePage } from './ui/students/StudentProfilePage';
import { SpikePage } from './ui/spike/SpikePage';
import { EvalPage } from './ui/eval/EvalPage';

export default function App() {
  const route = useRoute();
  useEffect(() => {
    // Persist the AI call log (purpose, where, latency, valid) locally; no content is logged.
    setAILogSink((e) => void store.logAI({ at: e.at, purpose: e.purpose, where: e.where, latencyMs: e.latencyMs, valid: e.valid }));
  }, []);

  let page;
  const [a, b, c, d] = route;
  if (a === 'tests' && b === 'new') page = <NewTestPage />;
  else if (a === 'test' && b && c === 'review' && d) page = <ReviewPage testId={b} studentId={d} />;
  else if (a === 'test' && b && c === 'type' && d) page = <TypeAnswersPage testId={b} studentId={d} />;
  else if (a === 'test' && b && c === 'plan' && d) page = <LessonPlanPage testId={b} planId={d} />;
  else if (a === 'test' && b) page = <TestPage testId={b} tab={c} />;
  else if (a === 'students') page = <StudentsPage classId={b} />;
  else if (a === 'student' && b && c) page = <StudentProfilePage classId={b} studentId={c} />;
  else if (a === 'school') page = <SchoolPage />;
  else if (a === 'ai') page = <AIPage />;
  else if (a === 'spike') page = <SpikePage />;
  else if (a === 'eval' && import.meta.env.DEV) page = <EvalPage />;
  else if (a === 'tests') page = <HomePage />;
  else return <LandingPage />;

  return (
    <div className="app">
      <Sidebar route={route} />
      <main className="main">
        {!firebaseConfigured && (
          <div className="banner">
            Firebase is not configured. Copy <code>app/.env.example</code> to <code>app/.env.local</code>, fill in your web app config,
            and restart <code>npm run dev</code>.
          </div>
        )}
        {page}
      </main>
    </div>
  );
}

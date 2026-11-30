import { useState } from 'react';
import { loadDemo, DEMO_TEST_ID } from '../../data/seed';
import { go } from '../shared/hooks';
import { BrandMark, Icon, type IconName } from '../shared/Icon';

const base = import.meta.env.BASE_URL;

const PAINS = [
  ['A score, not a story', 'A total says nothing about why a student lost marks, or which ideas the class actually missed.'],
  ['Every child blurs into the class', 'Who is strong in statistics but stuck on Python? Finding out takes hours of digging through old sheets.'],
  ['Patterns stay hidden', 'The same mix-up appears in a dozen sheets and nobody has time to spot it.'],
  ['Reteaching is guesswork', 'Without evidence, the next lesson repeats the chapter instead of fixing the gap.'],
  ['Marking eats the time', 'Reading, totalling and re-checking leave little time for the students themselves.'],
  ['Privacy worries with AI tools', 'Most AI tools upload every child’s work to a server.'],
];

const WINS: [IconName, string, string][] = [
  ['students', 'Know every student', 'Strengths, gaps and repeated mix-ups.'],
  ['target', 'See what the class missed', 'Concepts ranked, with the reasons.'],
  ['book', 'Know what to teach next', 'Period-wise lesson plans in seconds.'],
  ['shield', 'Evidence for every mark', 'Each suggestion quotes the student.'],
  ['lock', 'Private by design', 'Gemini Nano works on your laptop.'],
  ['checkCircle', 'Teacher decides', 'Suggestions, never final grades.'],
];

const FEATURES: [IconName, string, string, string][] = [
  ['students', 'Student profiles', 'Each student’s average by subject against the class, strengths, areas to improve and repeated mix-ups, built on the laptop.', '#d64a8a'],
  ['chart', 'Class insights', 'Concepts ranked by how many students lost marks, the most common mix-ups, and progress since the last test.', '#e08a2c'],
  ['book', 'Reteaching lesson plans', 'Period-wise plans with objectives, Bloom-tagged outcomes, the 5E process, assessment and resources.', '#4f7fd0'],
  ['pen', 'Feedback students can use', 'Ticks, crosses and circled marks on the sheet, plus “Student wrote / Correction / Why it matters” notes.', '#d64a3e'],
  ['school', 'School view', 'Heads of department compare concepts across sections from class-level counts. Small groups stay hidden.', '#3f8f5a'],
  ['key', 'Answer key in 20 seconds', 'Upload the question paper. The cloud drafts every answer, marking point, worked solution and diagram. You approve.', '#6366f1'],
  ['laptop', 'Answers checked on-device', 'Gemini Nano reads each sheet and checks it one marking point at a time on your laptop, with the name area blacked out first.', '#2f9d9a'],
  ['shield', 'Evidence verifier', 'Every “got it” must quote the student’s own words. Code checks each quote and every equation.', '#7550d8'],
  ['checkCircle', 'You stay in charge', 'Every mark is a suggestion until you confirm it. Strict or lenient marking, your choice.', '#1f8a5b'],
];

const FLOW: [IconName, string, string][] = [
  ['key', 'Answer key', 'From the question paper'],
  ['camera', 'Photograph sheets', 'Name area masked'],
  ['laptop', 'Checked on laptop', 'Gemini Nano'],
  ['eye', 'Review', 'You decide marks'],
  ['chart', 'Class insights', 'What the class missed'],
  ['students', 'Student profiles', 'Where each child stands'],
  ['calendar', 'Lesson plan', 'Ready to teach'],
];

const PREVIEWS: [string, string, string][] = [
  ['insights', 'Insights', 'Concepts ranked by the share of students who lost marks, the top mix-ups and a follow-up against earlier tests.'],
  ['student', 'Students', 'A profile per student: averages by subject against the class, strengths and areas to improve.'],
  ['review', 'Review', 'The sheet with red-pen marks beside each answer, the quoted evidence highlighted, and one-tap changes.'],
  ['key', 'Answer key', 'Worked solutions, marks distribution, marking notes, Bloom level and a teaching diagram, beside the question paper.'],
  ['school', 'School', 'The same concept across sections, from published class-level counts only.'],
  ['consent', 'Privacy', 'No silent fallback: without Gemini Nano, the teacher sees exactly what would be sent before anything leaves.'],
];

const STATS: [string, string][] = [
  ['r 0.76', 'agreement with a teacher’s totals on 50 real exam scripts'],
  ['20 / 20', 'multiple-choice answers matched the official key'],
  ['~22 s', 'to draft a 35-question answer key'],
  ['95.3%', 'of words read correctly on-device by Gemini Nano'],
];

const AUDIENCE: [IconName, string, string][] = [
  ['pen', 'Class teachers', 'Know where each student stands after every test, and walk into the next lesson knowing what to reteach.'],
  ['school', 'Heads of department', 'See which concepts are weak across sections and plan department-wide fixes.'],
  ['lock', 'Privacy-conscious schools', 'Children’s work stays on school laptops. Only public material reaches the cloud.'],
  ['students', 'Tutors and coaching centres', 'Track each learner’s strengths and repeated mistakes across tests and subjects.'],
];

const FAQ: [string, string][] = [
  ['Does children’s work leave the laptop?', 'No. Photos, transcripts, marks and names stay in the browser on the teacher’s laptop. Gemini Nano reads the handwriting on-device. The cloud only sees the question paper, the syllabus and class-level counts. If Gemini Nano isn’t available, nothing is sent unless the teacher approves the exact masked image shown to them.'],
  ['What do I need to run it?', 'Desktop Chrome on Windows, macOS, Linux or a Chromebook Plus, with Gemini Nano turned on. Without Nano, RedPen still works: you can approve cloud reading per sheet, or type the answers yourself.'],
  ['Does the AI decide the marks?', 'No. RedPen suggests marks with quoted evidence, and you confirm every one. Totals come only from marks you confirm.'],
  ['How accurate is it?', 'On neat handwriting, Gemini Nano read 95.3% of words correctly. On 50 real exam scripts, totals agreed with the teacher at r = 0.76, with suggestions on the strict side. A lenient marking style narrows the gap. Every number is measured, and documented in the project.'],
  ['Can I change the answer key?', 'Yes. Every answer, marking point, mark, look-for phrase and common mistake can be edited before you approve the key.'],
  ['What does the school see?', 'Only what a teacher chooses to publish: concept names and class-level counts from groups of 5 or more students. Never names, answers or photos.'],
];

function Frame({ src, alt, url = 'redpen-516210.web.app' }: { src: string; alt: string; url?: string }) {
  return (
    <div className="ld-frame">
      <div className="ld-frame-bar">
        <span style={{ background: '#f26d6d' }} />
        <span style={{ background: '#f5c451' }} />
        <span style={{ background: '#5fd08a' }} />
        <div className="ld-url">{url}</div>
      </div>
      <img src={`${base}landing/${src}.jpg`} alt={alt} loading="lazy" />
    </div>
  );
}

export function LandingPage() {
  const [tab, setTab] = useState(0);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState<number | null>(0);

  async function demo() {
    setLoading(true);
    try {
      await loadDemo();
      go(`/test/${DEMO_TEST_ID}/sheets`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="ld">
      <nav className="ld-nav">
        <div className="ld-wrap ld-nav-in">
          <a href="#/" className="brand" style={{ padding: 0 }}>
            <BrandMark size={36} />
            <span>RedPen</span>
          </a>
          <div className="ld-links">
            <a href="#features" onClick={(e) => (e.preventDefault(), document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' }))}>Features</a>
            <a href="#hybrid" onClick={(e) => (e.preventDefault(), document.getElementById('hybrid')?.scrollIntoView({ behavior: 'smooth' }))}>Privacy</a>
            <a href="#how" onClick={(e) => (e.preventDefault(), document.getElementById('how')?.scrollIntoView({ behavior: 'smooth' }))}>How it works</a>
            <a href="#faq" onClick={(e) => (e.preventDefault(), document.getElementById('faq')?.scrollIntoView({ behavior: 'smooth' }))}>FAQ</a>
          </div>
          <div className="row">
            <button className="ghost sm" onClick={demo} disabled={loading}>
              {loading ? <span className="spinner" /> : 'Try the demo'}
            </button>
            <button className="primary sm" onClick={() => go('/tests')}>
              Open RedPen <Icon name="arrow" size={15} />
            </button>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <header className="ld-wrap ld-hero">
        <div>
          <span className="ld-pill">
            <span className="dot" /> Gemini Nano on-device · Firebase AI Logic
          </span>
          <h1 className="ld-h1">
            Understand every student, <span className="grad-text">not just their score.</span>
          </h1>
          <p className="ld-lead">
            RedPen turns every test into a clear picture of your class and each child in it: which ideas landed, which mix-ups keep coming back, and what to teach next. Gemini Nano does the checking on your laptop, so children’s work never leaves the classroom.
          </p>
          <div className="row" style={{ gap: 12, marginTop: 28 }}>
            <button className="primary ld-cta" onClick={demo} disabled={loading}>
              {loading ? <span className="spinner" /> : <Icon name="play" size={16} />} Try the demo class
            </button>
            <button className="ghost ld-cta" onClick={() => go('/tests')}>
              Open RedPen <Icon name="arrow" size={16} />
            </button>
          </div>
          <div className="ld-checks">
            {['Answers never leave the laptop', 'The teacher decides every mark', 'Free, runs in Chrome'].map((t) => (
              <span key={t}>
                <Icon name="checkCircle" size={17} style={{ color: 'var(--green)' }} /> {t}
              </span>
            ))}
          </div>
        </div>
        <div className="ld-hero-visual">
          <Frame src="student" alt="RedPen student profile with averages by subject, strengths and areas to improve" />
          <div className="ld-float f1">
            <span className="badge badge-device">On this laptop · Gemini Nano</span>
          </div>
          <div className="ld-float f2">
            <Icon name="target" size={18} style={{ color: 'var(--lilac)' }} />
            <div>
              <b>Repeated mix-up spotted</b>
              <div className="tiny muted">across 3 tests, with the student’s words</div>
            </div>
          </div>
          <div className="ld-float f3">
            <span className="ld-score">+16</span>
            <div className="tiny muted">points above class in Maths for ML</div>
          </div>
        </div>
      </header>

      {/* Problem / solution */}
      <section className="ld-section ld-alt">
        <div className="ld-wrap">
          <div className="ld-head">
            <p className="ld-kicker">Why RedPen</p>
            <h2>A test tells you the score. RedPen tells you about the student.</h2>
            <p>Teachers spend hours on every test and still don’t know which ideas each child missed. RedPen takes on the marking work, keeps the evidence and shows you the patterns, for the class and for every student.</p>
          </div>
          <div className="ld-split">
            <div className="card ld-pain">
              <h3 className="row" style={{ color: 'var(--red)', gap: 8 }}>
                <Icon name="alert" size={19} /> Tests today
              </h3>
              <div className="stack-sm" style={{ marginTop: 14 }}>
                {PAINS.map(([h, p]) => (
                  <div key={h} className="row" style={{ alignItems: 'flex-start', flexWrap: 'nowrap', gap: 10 }}>
                    <span className="ld-x">
                      <Icon name="x" size={12} stroke={2.4} />
                    </span>
                    <div>
                      <b className="small">{h}</b>
                      <p className="tiny muted">{p}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="card ld-win">
              <h3 className="row" style={{ color: 'var(--green)', gap: 8 }}>
                <Icon name="checkCircle" size={19} /> With RedPen
              </h3>
              <div className="ld-win-grid">
                {WINS.map(([icon, h, p]) => (
                  <div key={h} className="ld-mini">
                    <span className="icon-chip" style={{ width: 34, height: 34, color: 'var(--green)', background: 'var(--green-tint)' }}>
                      <Icon name={icon} size={17} />
                    </span>
                    <div>
                      <b className="small">{h}</b>
                      <p className="tiny muted">{p}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="ld-section" id="features">
        <div className="ld-wrap">
          <div className="ld-head">
            <p className="ld-kicker">Features</p>
            <h2>From one test to a clear picture of every learner</h2>
            <p>RedPen handles the marking work so your time goes to the students: what each one knows, where they slip, and what the class needs next.</p>
          </div>
          <div className="ld-grid3">
            {FEATURES.map(([icon, h, p, color]) => (
              <div key={h} className="card ld-feature">
                <span className="icon-chip" style={{ color, background: `${color}14` }}>
                  <Icon name={icon} size={21} />
                </span>
                <h3 style={{ marginTop: 16 }}>{h}</h3>
                <p className="small muted" style={{ marginTop: 6 }}>{p}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Hybrid */}
      <section className="ld-section ld-alt" id="hybrid">
        <div className="ld-wrap">
          <div className="ld-head">
            <p className="ld-kicker">Hybrid AI, private by design</p>
            <h2>The AI comes to the children’s work, not the other way round</h2>
            <p>Firebase AI Logic routes every task explicitly. Anything that touches a child’s work runs on the laptop. The cloud only sees public material.</p>
          </div>
          <div className="ld-hybrid">
            <div className="card ld-side device">
              <div className="row" style={{ gap: 10 }}>
                <span className="icon-chip" style={{ color: '#fff', background: 'linear-gradient(135deg,#34b07a,#1f8a5b)' }}>
                  <Icon name="laptop" size={20} />
                </span>
                <div>
                  <h3>On this laptop</h3>
                  <p className="tiny muted">Gemini Nano · ONLY_ON_DEVICE</p>
                </div>
              </div>
              <ul className="ld-list">
                <li>Reading and checking each student’s answers</li>
                                <li>Red-pen feedback for each student</li>
                <li>Student profiles and summaries</li>
                <li>Names, photos, transcripts and marks: stored only here</li>
              </ul>
            </div>
            <div className="ld-guard">
              <span className="icon-chip" style={{ width: 54, height: 54, color: '#fff', background: 'var(--grad)' }}>
                <Icon name="shield" size={26} />
              </span>
              <b className="small">Outbound guard</b>
              <span className="tiny muted" style={{ textAlign: 'center' }}>Exact-field allowlist + content scan before anything leaves</span>
            </div>
            <div className="card ld-side cloud">
              <div className="row" style={{ gap: 10 }}>
                <span className="icon-chip" style={{ color: '#fff', background: 'var(--grad)' }}>
                  <Icon name="cloud" size={20} />
                </span>
                <div>
                  <h3>In the cloud</h3>
                  <p className="tiny muted">Gemini · ONLY_IN_CLOUD · public material only</p>
                </div>
              </div>
              <ul className="ld-list">
                <li>Drafting the answer key from the question paper</li>
                <li>Worked solutions and teaching diagrams</li>
                <li>Lesson plans from concept names and class-level percentages</li>
                <li>No silent fallback: student work goes only with the teacher’s OK</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="ld-section" id="how">
        <div className="ld-wrap">
          <div className="ld-head">
            <p className="ld-kicker">How it works</p>
            <h2>From a stack of tests to knowing your students</h2>
            <p>Every step is visible, editable and labelled with where the AI ran.</p>
          </div>
          <div className="ld-flow">
            {FLOW.map(([icon, h, p], i) => (
              <div key={h} className="ld-flow-step">
                <div className="ld-flow-icon">
                  <Icon name={icon} size={24} />
                  <span className="ld-flow-n">{i + 1}</span>
                </div>
                <b className="small">{h}</b>
                <span className="tiny muted">{p}</span>
                {i < FLOW.length - 1 && <span className="ld-flow-arrow">›</span>}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="ld-wrap">
        <div className="ld-stats">
          {STATS.map(([n, l]) => (
            <div key={n} className="card ld-stat">
              <div className="ld-stat-n grad-text">{n}</div>
              <p className="small muted">{l}</p>
            </div>
          ))}
        </div>
        <p className="tiny muted" style={{ textAlign: 'center', marginTop: 12 }}>
          Measured results, not targets. Method and full tables in the project’s testing notes.
        </p>
      </section>

      {/* Product preview */}
      <section className="ld-section">
        <div className="ld-wrap">
          <div className="ld-head">
            <p className="ld-kicker">Product preview</p>
            <h2>See RedPen at work</h2>
            <p>Real screens from the demo class. All students and answer sheets are fictional.</p>
          </div>
          <div className="tabs" style={{ margin: '0 auto 22px' }}>
            {PREVIEWS.map(([, label], i) => (
              <button key={label} className={`tab ${tab === i ? 'active' : ''}`} onClick={() => setTab(i)}>
                {label}
              </button>
            ))}
          </div>
          <p className="small muted" style={{ textAlign: 'center', maxWidth: 640, margin: '0 auto 20px' }}>{PREVIEWS[tab][2]}</p>
          <div style={{ maxWidth: 1100, margin: '0 auto' }}>
            <Frame src={PREVIEWS[tab][0]} alt={`${PREVIEWS[tab][1]} screen`} />
          </div>
        </div>
      </section>

      {/* Audience */}
      <section className="ld-section ld-alt">
        <div className="ld-wrap">
          <div className="ld-head">
            <p className="ld-kicker">Who it’s for</p>
            <h2>Built for the people who mark the papers</h2>
          </div>
          <div className="ld-grid4">
            {AUDIENCE.map(([icon, h, p]) => (
              <div key={h} className="card ld-feature">
                <span className="icon-chip" style={{ color: 'var(--blue)', background: 'var(--blue-tint)' }}>
                  <Icon name={icon} size={20} />
                </span>
                <h3 style={{ marginTop: 14 }}>{h}</h3>
                <p className="small muted" style={{ marginTop: 6 }}>{p}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="ld-section" id="faq">
        <div className="ld-wrap" style={{ maxWidth: 820 }}>
          <div className="ld-head">
            <span className="ld-pill" style={{ margin: '0 auto' }}>
              <Icon name="help" size={14} /> FAQ
            </span>
            <h2>Frequently asked questions</h2>
          </div>
          <div className="stack-sm">
            {FAQ.map(([q, a], i) => (
              <div key={q} className="card ld-faq">
                <button className="ld-faq-q" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
                  {q}
                  <span style={{ transform: open === i ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s' }}>
                    <Icon name="arrow" size={16} />
                  </span>
                </button>
                {open === i && <p className="small muted" style={{ marginTop: 10 }}>{a}</p>}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="ld-wrap" style={{ paddingBottom: 72 }}>
        <div className="ld-banner">
          <span className="icon-chip" style={{ width: 56, height: 56, color: '#fff', background: 'rgba(255,255,255,0.18)', margin: '0 auto' }}>
            <Icon name="check" size={28} stroke={2.6} />
          </span>
          <h2>Mark your next test on your own laptop</h2>
          <p>Load the demo class and see a handwritten sheet read, checked and turned into a lesson plan, in a few minutes.</p>
          <div className="row" style={{ justifyContent: 'center', gap: 12, marginTop: 22 }}>
            <button className="ld-white" onClick={demo} disabled={loading}>
              {loading ? <span className="spinner" /> : <Icon name="play" size={16} />} Try the demo class
            </button>
            <button className="ld-outline" onClick={() => go('/tests/new')}>
              Start a new test <Icon name="arrow" size={16} />
            </button>
          </div>
        </div>
      </section>

      <footer className="ld-footer">
        <div className="ld-wrap ld-foot-grid">
          <div>
            <div className="brand" style={{ padding: 0, color: '#fff' }}>
              <BrandMark size={34} />
              <span>RedPen</span>
            </div>
            <p className="small" style={{ marginTop: 10, maxWidth: 320, color: '#b9bce0' }}>
              Hybrid AI marking for teachers. Gemini Nano on the laptop for children’s work; the cloud for public material only.
            </p>
          </div>
          <div>
            <p className="ld-foot-h">Product</p>
            <a href="#/tests">Tests</a>
            <a href="#/tests/new">New test</a>
            <a href="#/students">Students</a>
            <a href="#/school">School view</a>
          </div>
          <div>
            <p className="ld-foot-h">Trust</p>
            <a href="#/ai">Where AI runs</a>
            <a href="#hybrid" onClick={(e) => (e.preventDefault(), document.getElementById('hybrid')?.scrollIntoView({ behavior: 'smooth' }))}>Privacy design</a>
            <a href="#faq" onClick={(e) => (e.preventDefault(), document.getElementById('faq')?.scrollIntoView({ behavior: 'smooth' }))}>FAQ</a>
          </div>
          <div>
            <p className="ld-foot-h">Built with</p>
            <span>Firebase AI Logic</span>
            <span>Gemini Nano in Chrome</span>
            <span>Firestore · App Check</span>
          </div>
        </div>
        <div className="ld-wrap ld-foot-bottom">
          <span>Built for #BuildHybridAI 2026 · Apache-2.0</span>
          <span>Demo data is fictional.</span>
        </div>
      </footer>
    </div>
  );
}

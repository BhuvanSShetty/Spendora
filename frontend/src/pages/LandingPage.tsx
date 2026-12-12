import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Check,
  CircleDollarSign,
  Inbox,
  LayoutGrid,
  ReceiptText,
  Smartphone,
  Target,
} from 'lucide-react';
import { Brand } from '../components/layout/Sidebar';
import { scrollTourProgress } from '../lib/scrollTour';
import './landing.css';

const spending = [
  { name: 'Food & dining', amount: '₹4,280', color: 'blue' },
  { name: 'Shopping', amount: '₹2,450', color: 'sage' },
  { name: 'Bills & utilities', amount: '₹1,870', color: 'aqua' },
];

function DashboardPreview() {
  return (
    <div className="tour-dashboard" aria-hidden="true">
      <div className="tour-window-bar">
        <span className="tour-window-brand">
          <img src="/spendora-mark.svg" alt="" /> spendora.
        </span>
        <span>Overview</span>
        <span className="tour-example">EXAMPLE</span>
      </div>
      <div className="tour-dashboard-body">
        <div className="tour-dashboard-title">
          <span>YOUR OVERVIEW</span>
          <span>December 2026</span>
        </div>
        <h3>A clearer view of your money.</h3>
        <div className="tour-dashboard-metrics">
          <div>
            <small>Today’s spending</small>
            <strong>₹1,280</strong>
            <span>Expenses less refunds</span>
          </div>
          <div>
            <small>Monthly spending</small>
            <strong>₹8,600</strong>
            <span>Across your categories</span>
          </div>
          <div>
            <small>Budget remaining</small>
            <strong>₹6,400</strong>
            <span>For this month</span>
          </div>
        </div>
        <div className="tour-dashboard-bottom">
          <div className="tour-chart">
            <div>
              <strong>Spending over time</strong>
              <span>This month</span>
            </div>
            <div className="tour-bars">
              {[22, 38, 29, 57, 43, 75, 48, 64, 39, 80, 53, 68].map((value, index) => (
                <i key={index} style={{ height: `${value}%` }} />
              ))}
            </div>
            <div className="tour-axis">
              <span>01</span>
              <span>08</span>
              <span>15</span>
              <span>22</span>
              <span>30</span>
            </div>
          </div>
          <div className="tour-categories">
            <strong>By category</strong>
            <div className="tour-mini-ring" />
            {spending.map((item) => (
              <div key={item.name}>
                <i className={item.color} />
                <span>{item.name}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function ScrollDemo() {
  const rootRef = useRef<HTMLElement>(null);
  const [activeStep, setActiveStep] = useState(0);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const chapters = Array.from(root.querySelectorAll<HTMLElement>('[data-demo-chapter]'));
    const scenes = Array.from(root.querySelectorAll<HTMLElement>('[data-phone-scene]'));
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let previousStep = -1;
    const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

    function update() {
      frame = 0;
      const rootBounds = root!.getBoundingClientRect();
      if (rootBounds.top > window.innerHeight * 1.5 || rootBounds.bottom < -window.innerHeight)
        return;
      const anchor = window.innerHeight * (window.innerWidth <= 900 ? 0.76 : 0.5);
      const positions = chapters.map((chapter) => {
        const bounds = chapter.getBoundingClientRect();
        return bounds.top + bounds.height * 0.42;
      });
      const progress = scrollTourProgress(positions, anchor);
      const active = Math.round(progress);
      const stage = root!.querySelector<HTMLElement>('.phone-story-stage');
      if (stage) {
        const stageBottom = stage.getBoundingClientRect().bottom;
        chapters.forEach((chapter) => {
          const content = chapter.querySelector<HTMLElement>('.phone-chapter-content');
          if (!content) return;
          const visible =
            window.innerWidth <= 900 && !reducedMotion.matches
              ? clamp((content.getBoundingClientRect().top - stageBottom + 4) / 24, 0, 1)
              : 1;
          content.style.opacity = String(visible);
        });
      }
      if (active !== previousStep) {
        previousStep = active;
        setActiveStep(active);
      }
      const entrance = clamp(
        (window.innerHeight - rootBounds.top) / (window.innerHeight * 0.65),
        0,
        1,
      );
      root!.style.setProperty(
        '--phone-enter-y',
        reducedMotion.matches ? '0px' : `${(1 - entrance) * 80}px`,
      );
      root!.style.setProperty(
        '--phone-enter-scale',
        reducedMotion.matches ? '1' : String(0.9 + entrance * 0.1),
      );
      root!.style.setProperty(
        '--phone-enter-opacity',
        reducedMotion.matches ? '1' : String(0.45 + entrance * 0.55),
      );
      scenes.forEach((scene, index) => {
        const distance = progress - index;
        const visibility = reducedMotion.matches
          ? Number(index === active)
          : Number(Math.abs(distance) < 1);
        scene.style.opacity = String(visibility);
        scene.style.transform = reducedMotion.matches ? 'none' : `translateY(${-distance * 100}%)`;
        const nextDistance =
          positions[index + 1] !== undefined
            ? positions[index + 1] - positions[index]
            : positions[index] - positions[index - 1];
        const chapterProgress = clamp(
          (anchor - positions[index]) / Math.max(nextDistance, 1),
          0,
          1,
        );
        const action = reducedMotion.matches ? 1 : clamp(0.55 + chapterProgress * 0.8, 0, 1);
        scene.style.setProperty('--action-reveal', String(action));
        scene.style.setProperty('--action-offset', `${(1 - action) * 24}px`);
      });
    }
    function schedule() {
      if (!frame) frame = window.requestAnimationFrame(update);
    }
    schedule();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    reducedMotion.addEventListener('change', schedule);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      reducedMotion.removeEventListener('change', schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <section className="phone-story" id="features" ref={rootRef} aria-label="How Spendora works">
      <div className="phone-story-chapters">
        <article className="phone-chapter" data-demo-chapter>
          <div className="phone-chapter-content">
            <span className="tour-index">
              01 <i /> CAPTURE
            </span>
            <h2>
              An alert arrives.
              <br />
              <span>Spendora takes note.</span>
            </h2>
            <p>
              Add an expense yourself, or set up your phone to send matching transaction alerts to
              Spendora.
            </p>
            <div className="tour-detail">
              <Smartphone size={18} />
              <span>Phone capture is optional and requires setup.</span>
            </div>
          </div>
        </article>
        <article className="phone-chapter" data-demo-chapter>
          <div className="phone-chapter-content">
            <span className="tour-index">
              02 <i /> REVIEW
            </span>
            <h2>
              Make it yours.
              <br />
              <span>Add the context.</span>
            </h2>
            <p>
              Captured transactions wait in your review inbox. Choose a category and add a remark
              when you’re ready.
            </p>
            <div className="tour-detail">
              <Inbox size={18} />
              <span>Nothing to finish right away.</span>
            </div>
          </div>
        </article>
        <article className="phone-chapter" data-demo-chapter>
          <div className="phone-chapter-content">
            <span className="tour-index">
              03 <i /> UNDERSTAND
            </span>
            <h2>
              See where it goes.
              <br />
              <span>Find your patterns.</span>
            </h2>
            <p>
              See spending across categories and explore your trends over the period you choose.
            </p>
            <div className="tour-detail">
              <BarChart3 size={18} />
              <span>Your spending, in context.</span>
            </div>
          </div>
        </article>
        <article className="phone-chapter" data-demo-chapter>
          <div className="phone-chapter-content">
            <span className="tour-index">
              04 <i /> PLAN
            </span>
            <h2>
              Make a plan.
              <br />
              <span>Keep it flexible.</span>
            </h2>
            <p>Set monthly category budgets and see how your spending compares to each limit.</p>
            <div className="tour-detail">
              <Target size={18} />
              <span>Adjust your limits when plans change.</span>
            </div>
          </div>
        </article>
      </div>
      <div className="phone-story-stage" aria-hidden="true">
        <div className="phone-stage-aura" />
        <div className="scroll-phone">
          <div className="scroll-phone-frame">
            <div className="scroll-phone-island" />
            <div className="scroll-phone-screen">
              <div className="scroll-phone-status">
                <span>9:41</span>
                <span>● ● ▰</span>
              </div>
              <div className="scroll-phone-brand">
                <img src="/spendora-mark.svg" alt="" />
                <strong>spendora.</strong>
                <span>EXAMPLE</span>
              </div>
              <div className="scroll-phone-scenes">
                <div className="scroll-phone-scene scene-message" data-phone-scene>
                  <span className="phone-scene-label">A NEW ALERT</span>
                  <h3>
                    It starts with
                    <br />a message.
                  </h3>
                  <div className="phone-alert motion-item">
                    <div>
                      <span className="phone-alert-icon">
                        <ReceiptText size={18} />
                      </span>
                      <strong>Messages</strong>
                      <small>NOW</small>
                    </div>
                    <p>₹480 spent at Corner Café. Your transaction alert is ready.</p>
                  </div>
                  <div className="phone-status-note">
                    <Check size={15} /> Sent to Spendora for review
                  </div>
                </div>
                <div className="scroll-phone-scene scene-review" data-phone-scene>
                  <span className="phone-scene-label">REVIEW INBOX</span>
                  <h3>
                    One small
                    <br />
                    detail to add.
                  </h3>
                  <div className="phone-review-card motion-item">
                    <div className="phone-review-heading">
                      <span className="phone-alert-icon">
                        <ReceiptText size={18} />
                      </span>
                      <span>
                        <strong>Corner Café</strong>
                        <small>Waiting for review</small>
                      </span>
                      <b>₹480</b>
                    </div>
                    <div className="phone-category-label">CATEGORY</div>
                    <div className="phone-category-choice">
                      <span>
                        <i /> Food &amp; dining
                      </span>
                      <Check size={15} />
                    </div>
                    <div className="phone-confirm">
                      <Check size={14} /> Confirm transaction
                    </div>
                  </div>
                </div>
                <div className="scroll-phone-scene scene-insights" data-phone-scene>
                  <span className="phone-scene-label">YOUR INSIGHTS</span>
                  <h3>
                    A clearer
                    <br />
                    picture.
                  </h3>
                  <div className="phone-insight-card motion-item">
                    <div className="phone-card-header">
                      <strong>Expense breakdown</strong>
                      <small>THIS MONTH</small>
                    </div>
                    <div className="phone-story-ring">
                      <div>
                        <small>Spent</small>
                        <strong>₹8,600</strong>
                      </div>
                    </div>
                    <div className="phone-insight-row">
                      <i className="blue" />
                      <span>Food &amp; dining</span>
                      <b>₹4,280</b>
                    </div>
                    <div className="phone-insight-row">
                      <i className="sage" />
                      <span>Shopping</span>
                      <b>₹2,450</b>
                    </div>
                    <div className="phone-insight-row">
                      <i className="aqua" />
                      <span>Bills &amp; utilities</span>
                      <b>₹1,870</b>
                    </div>
                  </div>
                </div>
                <div className="scroll-phone-scene scene-budget" data-phone-scene>
                  <span className="phone-scene-label">YOUR BUDGETS</span>
                  <h3>
                    Know where
                    <br />
                    you stand.
                  </h3>
                  <div className="phone-budget-card motion-item">
                    <div className="phone-card-header">
                      <strong>Food &amp; dining</strong>
                      <small>ON TRACK</small>
                    </div>
                    <div className="phone-budget-amount">
                      ₹4,280 <span>of ₹6,000</span>
                    </div>
                    <div className="phone-budget-track">
                      <span />
                    </div>
                    <div className="phone-budget-caption">
                      <span>71% used</span>
                      <strong>₹1,720 left</strong>
                    </div>
                  </div>
                  <div className="phone-status-note">
                    <Target size={15} /> Plan for what matters to you
                  </div>
                </div>
              </div>
              <div className="scroll-phone-nav">
                <LayoutGrid size={16} />
                <ReceiptText size={16} />
                <BarChart3 size={16} />
                <Inbox size={16} />
                <span>•••</span>
              </div>
            </div>
          </div>
        </div>
        <div className="phone-stage-caption">
          <span>AN ILLUSTRATIVE PREVIEW</span>
          <span className="phone-stage-counter">
            0{activeStep + 1} <i /> 04
          </span>
        </div>
      </div>
    </section>
  );
}

export function LandingPage({
  signedIn,
  onNavigate,
}: {
  signedIn: boolean;
  onNavigate: (route: 'login' | 'register' | 'overview' | 'connections') => void;
}) {
  useEffect(() => {
    document.title = 'Spendora · Keep track of your spending';
    const anchor = window.location.hash.slice(1);
    if (['how-it-works', 'features', 'mobile'].includes(anchor)) {
      document.getElementById(anchor)?.scrollIntoView();
    }
  }, []);

  const start = () => onNavigate(signedIn ? 'overview' : 'register');
  return (
    <div className="landing">
      <header className="landing-nav">
        <a href="/" className="landing-brand" aria-label="Spendora home">
          <Brand />
        </a>
        <nav aria-label="Main navigation">
          <a href="#how-it-works" className="landing-nav-link">
            Explore
          </a>
          <a href="#mobile" className="landing-nav-link">
            On your phone
          </a>
          {!signedIn && (
            <button className="landing-signin" onClick={() => onNavigate('login')}>
              Sign in
            </button>
          )}
          <button className="landing-nav-cta" onClick={start}>
            {signedIn ? 'Open workspace' : 'Get started'}
          </button>
        </nav>
      </header>
      <main>
        <section className="tour-hero">
          <div className="tour-hero-copy">
            <span className="tour-eyebrow">PERSONAL FINANCE, MADE CLEARER</span>
            <h1>
              Know where
              <br />
              <span>your money goes.</span>
            </h1>
            <p>Expenses, budgets and the little details in between. All together, in one place.</p>
            <div className="tour-hero-actions">
              <button className="tour-primary" onClick={start}>
                {signedIn ? 'Open workspace' : 'Get started'} <ArrowRight size={17} />
              </button>
              {!signedIn && (
                <button className="tour-text-action" onClick={() => onNavigate('login')}>
                  Sign in <ArrowUpRight size={16} />
                </button>
              )}
            </div>
          </div>
          <div className="tour-hero-art">
            <DashboardPreview />
          </div>
          <a href="#how-it-works" className="tour-scroll-hint">
            <span>SCROLL TO EXPLORE</span>
            <ArrowDown size={15} />
          </a>
        </section>

        <div className="tour-intro" id="how-it-works">
          <span className="tour-eyebrow">A BETTER WAY TO KEEP TRACK</span>
          <h2>
            Less to remember.
            <br />
            <span>More to understand.</span>
          </h2>
          <p>Take a look at what Spendora can do.</p>
        </div>

        <ScrollDemo />

        <section className="phone-setup" id="mobile">
          <div className="phone-setup-heading">
            <span className="tour-index">
              05 <i /> ON YOUR PHONE
            </span>
            <h2>
              Your phone.
              <br />
              <span>Your choice.</span>
            </h2>
            <p>Bring transaction alerts into Spendora with the setup that works for your phone.</p>
          </div>
          <div className="phone-setup-grid">
            <article className="phone-setup-card">
              <span className="phone-setup-icon">
                <Smartphone size={20} />
              </span>
              <span className="phone-setup-platform">ANDROID</span>
              <h3>Spendora Capture</h3>
              <p>
                Enable SMS access in the Android app to send matching new messages to your account.
              </p>
            </article>
            <article className="phone-setup-card">
              <span className="phone-setup-icon">
                <ReceiptText size={20} />
              </span>
              <span className="phone-setup-platform">IPHONE</span>
              <h3>Apple Shortcuts</h3>
              <p>Add the Shortcut and set up a Messages automation using your capture key.</p>
            </article>
          </div>
          <button
            className="tour-inline-link"
            onClick={() => onNavigate(signedIn ? 'connections' : 'login')}
          >
            {signedIn ? 'Open connections' : 'Sign in to set up your phone'}{' '}
            <ArrowUpRight size={16} />
          </button>
        </section>

        <section className="tour-end">
          <div>
            <span className="tour-eyebrow">ALSO IN SPENDORA</span>
            <h2>The rest of the picture.</h2>
          </div>
          <div className="tour-end-items">
            <span>
              <LayoutGrid size={18} /> Transactions &amp; categories
            </span>
            <span>
              <CircleDollarSign size={18} /> Loans &amp; repayments
            </span>
            <span>
              <Inbox size={18} /> Review reminders
            </span>
          </div>
          <button className="tour-primary" onClick={start}>
            {signedIn ? 'Open workspace' : 'Create your account'} <ArrowRight size={17} />
          </button>
        </section>
      </main>
      <footer className="tour-footer">
        <Brand />
        <span>A simpler way to track your spending.</span>
        <button onClick={() => onNavigate(signedIn ? 'overview' : 'login')}>
          {signedIn ? 'Open workspace' : 'Sign in'} <ArrowUpRight size={14} />
        </button>
      </footer>
    </div>
  );
}

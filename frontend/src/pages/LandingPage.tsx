import { useEffect } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Check,
  CircleDollarSign,
  Clock3,
  CreditCard,
  Layers2,
  LockKeyhole,
  ReceiptText,
  Smartphone,
  Sparkles,
  Target,
  WalletCards,
} from 'lucide-react';
import { Brand } from '../components/layout/Sidebar';
import './landing.css';

const activity = [
  { icon: '↗', name: 'Coffee', category: 'Food & drink', amount: '− ₹280', color: 'peach' },
  { icon: '◈', name: 'Groceries', category: 'Groceries', amount: '− ₹1,240', color: 'mint' },
  { icon: '♪', name: 'Subscriptions', category: 'Lifestyle', amount: '− ₹499', color: 'lilac' },
];
const bars = [31, 53, 42, 72, 55, 83, 67, 95, 74, 60, 87, 70];

export function LandingPage({
  signedIn,
  onNavigate,
}: {
  signedIn: boolean;
  onNavigate: (route: 'login' | 'register' | 'overview' | 'connections') => void;
}) {
  // Support links to the "how it works" section after route normalization.
  useEffect(() => {
    document.title = 'Spendora · Keep track of your spending';
    if (window.location.hash !== '#how-it-works') return;
    window.history.replaceState(
      window.history.state,
      '',
      `${window.location.pathname}${window.location.search}`,
    );
    document.getElementById('how-it-works')?.scrollIntoView();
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
            How it works
          </a>
          <a href="#features" className="landing-nav-link">
            Features
          </a>
          {!signedIn && (
            <button className="landing-signin" onClick={() => onNavigate('login')}>
              Sign in
            </button>
          )}
          <button className="landing-nav-cta" onClick={start}>
            {signedIn ? 'Open workspace' : 'Get started'} <ArrowUpRight size={15} />
          </button>
        </nav>
      </header>
      <main>
        <section className="landing-hero">
          <div className="landing-hero-copy">
            <div className="landing-eyebrow">
              <span className="landing-pulse" /> A PERSONAL EXPENSE TRACKER
            </div>
            <h1>
              Know where
              <br />
              <em>your money</em>
              <br />
              goes<span>.</span>
            </h1>
            <p>
              Track expenses, set budgets and keep up with the money you lend or borrow. Spendora
              keeps it all in one place.
            </p>
            <div className="landing-hero-actions">
              <button className="landing-primary" onClick={start}>
                {signedIn ? 'Open your workspace' : 'Create an account'} <ArrowRight size={19} />
              </button>
              <a className="landing-secondary" href="#how-it-works">
                See how it works <ArrowDown size={16} />
              </a>
            </div>
            <div className="landing-reassurance">
              <LockKeyhole size={15} />
              <span>Built for daily use.</span>
              <span className="landing-divider" />
              <span>Available on the web and your phone.</span>
            </div>
          </div>
          <div
            className="landing-visual"
            aria-label="Illustration of a Spendora workspace with example data"
          >
            <div className="landing-glow" />
            <div className="landing-orbit orbit-one" />
            <div className="landing-orbit orbit-two" />
            <div className="landing-dashboard">
              <div className="ld-header">
                <div className="ld-brand">
                  <img src="/spendora-mark.svg" alt="" />
                  <span>
                    spendora<span>.</span>
                  </span>
                </div>
                <span className="ld-menu">···</span>
              </div>
              <div className="ld-body">
                <div className="ld-topline">
                  <span>YOUR OVERVIEW</span>
                  <span className="ld-month">This month ⌄</span>
                </div>
                <p className="ld-hello">Your spending this month</p>
                <div className="ld-amount">
                  <small>Total spending</small>
                  <strong>
                    ₹24,680<span>.00</span>
                  </strong>
                  <div>
                    <span>↗</span> Across your transactions
                  </div>
                </div>
                <div className="ld-chart">
                  <div className="ld-chart-heading">
                    <strong>Spending over time</strong>
                    <span>Monthly</span>
                  </div>
                  <div className="ld-bars">
                    {bars.map((height, i) => (
                      <span
                        key={i}
                        style={{ height: `${height}%`, animationDelay: `${i * 45}ms` }}
                      />
                    ))}
                  </div>
                  <div className="ld-axis">
                    <span>JAN</span>
                    <span>APR</span>
                    <span>JUL</span>
                    <span>OCT</span>
                    <span>DEC</span>
                  </div>
                </div>
                <div className="ld-bottom">
                  <span>Recent activity</span>
                  <span>View all ↗</span>
                </div>
                {activity.slice(0, 2).map(({ icon, name, category, amount, color }) => (
                  <div className="ld-transaction" key={name}>
                    <span className={`ld-transaction-icon ${color}`}>{icon}</span>
                    <span>
                      <strong>{name}</strong>
                      <small>{category}</small>
                    </span>
                    <b>{amount}</b>
                  </div>
                ))}
              </div>
              <div className="ld-sample">Illustrative preview</div>
            </div>
            <div className="landing-float float-review">
              <span className="float-icon">
                <Check size={16} />
              </span>
              <span>
                <small>REVIEW INBOX</small>
                <strong>Ready for review.</strong>
              </span>
            </div>
            <div className="landing-float float-budget">
              <span className="budget-spark">
                <Sparkles size={17} />
              </span>
              <div>
                <small>BUDGET</small>
                <strong>On track this month.</strong>
              </div>
              <div className="float-progress">
                <span />
              </div>
            </div>
          </div>
        </section>
        <section id="how-it-works" className="landing-story">
          <div className="landing-section-heading">
            <div>
              <span className="landing-label">WHAT YOU CAN DO</span>
              <h2>
                Your spending,
                <br />
                <em>in context.</em>
              </h2>
            </div>
            <p>
              Keep a record of what you spend, understand the patterns and plan ahead without a
              complicated spreadsheet.
            </p>
          </div>
          <div className="landing-feature-grid" id="features">
            <article className="landing-feature feature-mint">
              <span className="feature-number">01 / CAPTURE</span>
              <div className="feature-icon">
                <ReceiptText size={24} />
              </div>
              <h3>Add expenses your way.</h3>
              <p>
                Add transactions manually or send supported alerts from your phone to your review
                inbox.
              </p>
              <div className="feature-mini">
                <span className="feature-mini-icon">
                  <CreditCard size={16} />
                </span>
                <span>
                  <strong>Transaction captured</strong>
                  <small>Waiting for review</small>
                </span>
                <Check size={17} />
              </div>
            </article>
            <article className="landing-feature feature-dark">
              <span className="feature-number">02 / UNDERSTAND</span>
              <div className="feature-icon">
                <BarChart3 size={24} />
              </div>
              <h3>See where it goes.</h3>
              <p>Browse spending by category and look back at your trends over time.</p>
              <div className="feature-dots">
                <span />
                <span />
                <span />
                <span />
                <span />
                <span />
                <span />
                <span />
              </div>
            </article>
            <article className="landing-feature feature-cream">
              <span className="feature-number">03 / PLAN</span>
              <div className="feature-icon">
                <Target size={24} />
              </div>
              <h3>Set a budget.</h3>
              <p>Set limits by category and see how much you have left to spend.</p>
              <div className="feature-plan">
                <span>
                  <b>Monthly budget</b>
                  <b>On track ↗</b>
                </span>
                <i>
                  <i />
                </i>
              </div>
            </article>
          </div>
        </section>
        <section className="landing-flow">
          <div className="landing-flow-copy">
            <span className="landing-label">MORE THAN EXPENSES</span>
            <h2>
              The details
              <br />
              <em>in one place.</em>
            </h2>
            <p>
              Use the tools you need, whether you’re checking a recent transaction or settling up
              with a friend.
            </p>
            <button className="landing-text-link" onClick={start}>
              {signedIn ? 'Open your workspace' : 'Get started'} <ArrowRight size={18} />
            </button>
          </div>
          <div className="landing-flow-list">
            <div>
              <span>
                <Layers2 size={20} />
              </span>
              <div>
                <strong>Transactions and categories</strong>
                <p>Find, categorise and review everything in one place.</p>
              </div>
              <ArrowUpRight size={17} />
            </div>
            <div>
              <span>
                <WalletCards size={20} />
              </span>
              <div>
                <strong>Budgets by category</strong>
                <p>Set category budgets and see where you stand.</p>
              </div>
              <ArrowUpRight size={17} />
            </div>
            <div>
              <span>
                <CircleDollarSign size={20} />
              </span>
              <div>
                <strong>Loans and repayments</strong>
                <p>Record loans and repayments alongside your spending.</p>
              </div>
              <ArrowUpRight size={17} />
            </div>
            <div>
              <span>
                <Clock3 size={20} />
              </span>
              <div>
                <strong>Review reminders</strong>
                <p>Choose a reminder time for items waiting for review.</p>
              </div>
              <ArrowUpRight size={17} />
            </div>
          </div>
        </section>
        <section className="landing-mobile" id="mobile">
          <div className="landing-mobile-heading">
            <div>
              <span className="landing-label">ON YOUR PHONE</span>
              <h2>
                Keep up as
                <br />
                <em>you go.</em>
              </h2>
            </div>
            <p>
              Your phone can help bring transaction alerts into Spendora. Choose the setup that
              works for your device.
            </p>
          </div>
          <div className="landing-mobile-grid">
            <article className="landing-mobile-card">
              <div className="landing-mobile-icon">
                <Smartphone size={21} />
              </div>
              <span className="landing-mobile-platform">ANDROID</span>
              <h3>Spendora Capture</h3>
              <p>
                Sign in to the Android app and enable SMS access. It can send matching new messages
                to your review inbox.
              </p>
              <div className="landing-mobile-note">
                You choose whether to enable capture. Matching messages are sent to your account.
              </div>
            </article>
            <article className="landing-mobile-card">
              <div className="landing-mobile-icon">
                <Layers2 size={21} />
              </div>
              <span className="landing-mobile-platform">IPHONE</span>
              <h3>Apple Shortcuts</h3>
              <p>
                Add the Spendora Shortcut, connect your account with a capture key and set up the
                Messages automation.
              </p>
              <div className="landing-mobile-note">
                Review captured alerts on the web whenever you’re ready.
              </div>
            </article>
          </div>
          <div className="landing-mobile-bottom">
            <span>Already using Spendora?</span>
            <button onClick={() => onNavigate(signedIn ? 'connections' : 'login')}>
              {signedIn ? 'Open connections' : 'Sign in to set up your phone'}{' '}
              <ArrowUpRight size={15} />
            </button>
          </div>
        </section>
      </main>
      <footer className="landing-footer">
        <Brand />
        <span>A simpler way to track your spending.</span>
        <button onClick={() => onNavigate(signedIn ? 'overview' : 'login')}>
          {signedIn ? 'Open workspace' : 'Already a member? Sign in'} <ArrowUpRight size={14} />
        </button>
      </footer>
    </div>
  );
}

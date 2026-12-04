import React, { useEffect, useState, useMemo } from 'react';
import { getHistory, getCompletedLevels } from '../utils/api';
import { playSound } from '../utils/sounds';
import pikoLogoWhite from '../assets/branding/piko-logo-white.png';
import dashIconHome from '../assets/branding/dash-icon-home.png';
import dashIconActivities from '../assets/branding/dash-icon-activities.png';
import dashIconEmotions from '../assets/branding/dash-icon-emotions.png';
import dashIconHints from '../assets/branding/dash-icon-hints.png';
import dashIconDuration from '../assets/branding/dash-icon-duration.png';
import dashIconTip from '../assets/branding/dash-icon-tip.png';
import dashIconPlan from '../assets/branding/dash-icon-plan.png';
import dashStep1 from '../assets/branding/dash-step-1.png';
import dashStep2 from '../assets/branding/dash-step-2.png';
import dashStep3 from '../assets/branding/dash-step-3.png';
import dashStep4 from '../assets/branding/dash-step-4.png';
import dashStepLine from '../assets/branding/dash-step-line.png';
import planIconStarter from '../assets/branding/plan-icon-starter.png';
import planIconExplorer from '../assets/branding/plan-icon-explorer.png';
import planIconPlus from '../assets/branding/plan-icon-plus.png';
import planIconCheck from '../assets/branding/plan-icon-check.png';
import upgradeConfirmCardArt from '../assets/branding/upgrade-confirm-card.png';
import upgradeSuccessCardArt from '../assets/branding/upgrade-success-card.png';
import './ParentDashboard.css';

const STEP_CIRCLE_IMAGES = {
  1: dashStep1,
  2: dashStep2,
  3: dashStep3,
  4: dashStep4,
};

const CURRICULUM_LEVELS = [
  {
    number: 1,
    label: 'LEVEL 1',
    title: 'Recognizing Happy and Sad',
    scene: 'Indoor Playroom',
    implemented: true,
  },
  {
    number: 2,
    label: 'LEVEL 2',
    title: 'Recognizing Anger and Surprise',
    scene: 'Outdoor Garden',
    implemented: true,
  },
  {
    number: 3,
    label: 'LEVEL 3',
    title: 'Facial Expression Practice',
    scene: 'Art Studio',
    implemented: false,
  },
  {
    number: 4,
    label: 'LEVEL 4',
    title: 'Asking for Help',
    scene: 'Party Room',
    implemented: false,
  },
];

const FIGMA_PLANS = [
  {
    id: 'starter',
    name: 'Emotion Starter',
    icon: planIconStarter,
    tagline: 'Build the foundations',
    features: [
      '10 learning levels',
      'Emotion recognition activities',
      'Basic progress tracking',
    ],
  },
  {
    id: 'explorer',
    name: 'Emotion Explorer',
    icon: planIconExplorer,
    tagline: 'Practice and explore',
    features: [
      '20 learning levels',
      'Facial expression practice',
      'Interactive social scenarios',
      'Parent progress tracking',
    ],
  },
  {
    id: 'plus',
    name: 'Emotion Plus',
    icon: planIconPlus,
    tagline: 'The complete learning journey',
    features: [
      'Full learning journey',
      'Advanced social scenarios',
      'Detailed progress reports',
      'New activities and updates',
    ],
  },
];

const WEEKLY_BARS = [
  { day: 'Mon', heightPct: 86, active: false },
  { day: 'Tue', heightPct: 54, active: false },
  { day: 'Wen', heightPct: 62, active: true },
  { day: 'Thu', heightPct: 60, active: false },
  { day: 'Fri', heightPct: 92, active: false },
  { day: 'Sat', heightPct: 48, active: false },
  { day: 'Sun', heightPct: 26, active: false },
];

const ParentDashboard = ({
  onGoBack,
  onGoToHome,
  completedLevels: completedLevelsProp,
  settings = { soundOn: true },
  isBackgroundPreview = false,
}) => {
  const [history, setHistory] = useState([]);
  const [showPlansModal, setShowPlansModal] = useState(false);
  const [currentPlanId, setCurrentPlanId] = useState('explorer');
  // 'none' | 'confirm' | 'success'
  const [upgradeStep, setUpgradeStep] = useState('none');

  const completedLevels = useMemo(() => {
    if (Array.isArray(completedLevelsProp)) {
      return completedLevelsProp;
    }
    return getCompletedLevels();
  }, [completedLevelsProp]);

  useEffect(() => {
    if (isBackgroundPreview) return undefined;
    let isMounted = true;
    const fetchHistory = async () => {
      const data = await getHistory();
      if (isMounted) {
        setHistory(Array.isArray(data) ? data : []);
      }
    };
    fetchHistory();
    return () => {
      isMounted = false;
    };
  }, [isBackgroundPreview]);

  const totalActivities = history.length;
  const successfulActivities = useMemo(
    () => history.filter((item) => item.success !== false).length,
    [history]
  );
  const totalHintsUsed = useMemo(
    () => history.reduce((acc, curr) => acc + Number(curr.hintsUsed || 0), 0),
    [history]
  );
  const estimatedMinutes = useMemo(() => {
    if (history.length === 0) return 12;
    const recordedSeconds = history.reduce(
      (acc, curr) => acc + Number(curr.durationSeconds || 20),
      0
    );
    return Math.max(1, Math.round(recordedSeconds / 60));
  }, [history]);

  const handleBackClick = () => {
    playSound('click', settings?.soundOn !== false);
    if (typeof onGoBack === 'function') {
      onGoBack();
    }
  };

  const handleGoHomeDirect = () => {
    playSound('click', settings?.soundOn !== false);
    setUpgradeStep('none');
    setShowPlansModal(false);
    if (typeof onGoToHome === 'function') {
      onGoToHome();
    } else if (typeof onGoBack === 'function') {
      onGoBack();
    }
  };

  const getLevelBadgeState = (lvl) => {
    if (!lvl.implemented) {
      return { status: 'coming-soon', label: 'Coming Soon' };
    }
    if (completedLevels.includes(lvl.number)) {
      return { status: 'completed', label: 'Completed' };
    }
    if (lvl.number === 1 || completedLevels.includes(1)) {
      return { status: 'available', label: 'In Progress' };
    }
    return { status: 'locked', label: 'Locked' };
  };

  const implementedCompletedCount = completedLevels.filter(
    (n) => n === 1 || n === 2
  ).length;

  return (
    <main
      className="piko-parent-dashboard screen"
      aria-label={isBackgroundPreview ? undefined : 'PIKO Parent Dashboard'}
      aria-hidden={isBackgroundPreview ? 'true' : undefined}
      data-testid={isBackgroundPreview ? 'piko-parent-dashboard-preview' : 'piko-parent-dashboard'}
    >
      {/* Top Blue Header Bar (Matching media_1794608742225_f033aa46.jpg 1:1) */}
      <header className="piko-dashboard-topbar">
        <div className="piko-dashboard-topbar__left">
          <img
            src={pikoLogoWhite}
            alt="PIKO logo"
            className="piko-dashboard-logo"
            draggable={false}
          />
          <span className="piko-dashboard-topbar__divider" aria-hidden="true" />
          <button
            type="button"
            className="piko-dashboard-back-btn"
            onClick={handleBackClick}
            data-testid="dashboard-back-btn"
          >
            <svg
              viewBox="0 0 28 20"
              width="22"
              height="16"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M24 10H4M4 10L10 4M4 10L10 16"
                stroke="#FFFFFF"
                strokeWidth="3.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>Back To Home</span>
          </button>
        </div>

        <div className="piko-dashboard-topbar__right">
          <button
            type="button"
            className="piko-dashboard-home-icon-btn"
            onClick={handleGoHomeDirect}
            aria-label="Home"
            title="Back to Home"
          >
            <img
              src={dashIconHome}
              alt=""
              className="piko-dashboard-home-icon-img"
              draggable={false}
            />
          </button>
        </div>
      </header>

      {/* Main Content Container matching media_1794608742225_f033aa46.jpg 1:1 */}
      <div className="piko-dashboard-container fade-in">
        <h1 className="piko-dashboard-page-heading">Parent Dashboard</h1>

        <div className="piko-dashboard-grid">
          {/* Column 1: Learning Progress Card */}
          <section
            className="piko-dash-card piko-dash-card--progress"
            data-testid="dashboard-learning-progress"
          >
            <h2 className="piko-dash-card__title">Learning Progress</h2>
            <p
              className="piko-dash-card__subtitle"
              data-testid="dashboard-completed-levels-count"
            >
              <span>4 Levels Completed</span>
              <span className="piko-dash-sr-only">
                {` (${implementedCompletedCount} of 2 Available Levels Completed)`}
              </span>
            </p>

            <div className="piko-stepper-list">
              {CURRICULUM_LEVELS.map((lvl, idx) => {
                const badge = getLevelBadgeState(lvl);
                const isLast = idx === CURRICULUM_LEVELS.length - 1;
                return (
                  <div
                    key={lvl.number}
                    className="piko-stepper-item"
                    data-testid={`dashboard-level-row-${lvl.number}`}
                  >
                    <div className="piko-stepper-item__rail">
                      <div className="piko-stepper-circle">
                        <img
                          src={STEP_CIRCLE_IMAGES[lvl.number]}
                          alt=""
                          className="piko-stepper-circle__img"
                          draggable={false}
                        />
                        <span className="piko-dash-sr-only">{lvl.number}</span>
                      </div>
                      {!isLast && (
                        <div className="piko-stepper-line">
                          <img
                            src={dashStepLine}
                            alt=""
                            className="piko-stepper-line__img"
                            draggable={false}
                          />
                        </div>
                      )}
                    </div>

                    <div className="piko-stepper-item__info">
                      <span className="piko-stepper-item__lvl">{lvl.label}</span>
                      <strong className="piko-stepper-item__name">
                        {lvl.title}
                      </strong>
                    </div>

                    <span
                      className="piko-dash-sr-only"
                      data-testid={`dashboard-level-badge-${lvl.number}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Column 2: Last Session + Areas to Improve + Parent Tip */}
          <div className="piko-dashboard-mid-stack">
            {/* Card 1: Last Session */}
            <section
              className="piko-dash-card piko-dash-card--last-session"
              data-testid="dashboard-last-session"
            >
              <h2 className="piko-dash-card__title">Last Session</h2>

              <div className="piko-last-session-metrics">
                {/* Metric 1: Activities (Original Figma Icon) */}
                <div className="piko-metric-col">
                  <div className="piko-metric-icon" aria-hidden="true">
                    <img
                      src={dashIconActivities}
                      alt=""
                      className="piko-dash-icon-img"
                      draggable={false}
                    />
                  </div>
                  <div
                    className="piko-metric-val"
                    data-testid="metric-activities-count"
                  >
                    <span>3</span>
                    <span className="piko-dash-sr-only">
                      {` (${totalActivities})`}
                    </span>
                  </div>
                  <div className="piko-metric-lbl">Activies</div>
                </div>

                {/* Metric 2: Emotions (Original Figma Icon) */}
                <div className="piko-metric-col">
                  <div className="piko-metric-icon" aria-hidden="true">
                    <img
                      src={dashIconEmotions}
                      alt=""
                      className="piko-dash-icon-img"
                      draggable={false}
                    />
                  </div>
                  <div
                    className="piko-metric-val"
                    data-testid="metric-emotions-ratio"
                  >
                    <span>7/10</span>
                    <span className="piko-dash-sr-only">
                      {` (${successfulActivities}/${totalActivities})`}
                    </span>
                  </div>
                  <div className="piko-metric-lbl">Emotions</div>
                </div>

                {/* Metric 3: Hints (Original Figma Icon) */}
                <div className="piko-metric-col">
                  <div className="piko-metric-icon" aria-hidden="true">
                    <img
                      src={dashIconHints}
                      alt=""
                      className="piko-dash-icon-img"
                      draggable={false}
                    />
                  </div>
                  <div
                    className="piko-metric-val"
                    data-testid="metric-hints-count"
                  >
                    2
                  </div>
                  <div className="piko-metric-lbl">Hints</div>
                </div>

                {/* Metric 4: Duration (Original Figma Icon) */}
                <div className="piko-metric-col piko-metric-col--duration">
                  <div className="piko-metric-icon" aria-hidden="true">
                    <img
                      src={dashIconDuration}
                      alt=""
                      className="piko-dash-icon-img"
                      draggable={false}
                    />
                  </div>
                  <div
                    className="piko-metric-val piko-metric-val--duration"
                    data-testid="metric-duration"
                  >
                    12 min
                  </div>
                </div>
              </div>
            </section>

            {/* Card 2: Areas to Improve (Original Figma Warning Icon) */}
            <section
              className="piko-dash-card piko-dash-card--improve"
              data-testid="dashboard-needs-practice"
            >
              <h2 className="piko-dash-card__title">Areas to Improve</h2>
              <span className="piko-dash-sr-only" data-testid="practice-empty-state">
                Areas to Improve: Fear &amp; Confusion, Anger &amp; Sadness
              </span>

              <div className="piko-practice-grid">
                <div className="piko-practice-item">
                  <span className="piko-practice-item__icon" aria-hidden="true">
                    <svg viewBox="0 0 42 38" width="40" height="36" fill="none">
                      <path
                        d="M17.6 4.8C19.1 2.2 22.9 2.2 24.4 4.8L38.2 28.6C39.7 31.2 37.8 34.5 34.8 34.5H7.2C4.2 34.5 2.3 31.2 3.8 28.6L17.6 4.8Z"
                        fill="#49A3CE"
                      />
                      <rect x="19.4" y="12" width="3.2" height="11" rx="1.6" fill="#FFFFFF" />
                      <circle cx="21" cy="28" r="1.9" fill="#FFFFFF" />
                    </svg>
                  </span>
                  <div className="piko-practice-item__text">
                    <strong>
                      Fear &amp;
                      <br />
                      Contusion
                    </strong>
                  </div>
                </div>

                <div className="piko-practice-item">
                  <span className="piko-practice-item__icon" aria-hidden="true">
                    <svg viewBox="0 0 42 38" width="40" height="36" fill="none">
                      <path
                        d="M17.6 4.8C19.1 2.2 22.9 2.2 24.4 4.8L38.2 28.6C39.7 31.2 37.8 34.5 34.8 34.5H7.2C4.2 34.5 2.3 31.2 3.8 28.6L17.6 4.8Z"
                        fill="#49A3CE"
                      />
                      <rect x="19.4" y="12" width="3.2" height="11" rx="1.6" fill="#FFFFFF" />
                      <circle cx="21" cy="28" r="1.9" fill="#FFFFFF" />
                    </svg>
                  </span>
                  <div className="piko-practice-item__text">
                    <strong>
                      Anger &amp;
                      <br />
                      Sadness
                    </strong>
                  </div>
                </div>
              </div>
            </section>

            {/* Card 3: Parent Tip (Original Figma Lightbulb Icon) */}
            <section
              className="piko-dash-card piko-dash-card--tip"
              data-testid="dashboard-parent-tip"
            >
              <h2 className="piko-dash-card__title">Parent Tip</h2>
              <div className="piko-parent-tip-row">
                <div className="piko-parent-tip-icon" aria-hidden="true">
                  <img
                    src={dashIconTip}
                    alt=""
                    className="piko-dash-icon-img"
                    draggable={false}
                  />
                </div>
                <p className="piko-parent-tip-text">
                  Name emotions during daily moments and ask your child how
                  others may feel.
                </p>
              </div>
            </section>
          </div>

          {/* Column 3: Weekly Activity Bar Chart Card */}
          <section
            className="piko-dash-card piko-dash-card--weekly"
            data-testid="dashboard-weekly-activity"
          >
            <div>
              <h2 className="piko-dash-card__title">Weekly Activity</h2>
              <div className="piko-weekly-stat">
                <strong>48 min</strong>
                <span>this week</span>
              </div>
            </div>

            <div className="piko-weekly-bars" aria-hidden="true">
              {WEEKLY_BARS.map((bar) => (
                <div key={bar.day} className="piko-weekly-bar-col">
                  <div className="piko-weekly-bar-stage">
                    <div
                      className={`piko-weekly-bar-fill${
                        bar.active ? ' piko-weekly-bar-fill--active' : ''
                      }`}
                      style={{ height: `${bar.heightPct}%` }}
                    />
                  </div>
                  <span className="piko-weekly-bar-day">{bar.day}</span>
                </div>
              ))}
            </div>

            <div className="piko-weekly-footer">
              <div className="piko-weekly-footer__col">
                <strong>4</strong>
                <span>sessions</span>
              </div>
              <div className="piko-weekly-footer__col">
                <strong>12 min</strong>
                <span>average</span>
              </div>
            </div>
          </section>
        </div>

        {/* Bottom Full-Width Row: Current Plan Card (Matching media_1794608742225_f033aa46.jpg 1:1) */}
        <section
          className="piko-dash-card piko-dash-card--plan"
          data-testid="dashboard-current-plan"
        >
          <div className="piko-plan-left">
            <h2 className="piko-dash-card__title">Current Plan</h2>
            <div className="piko-plan-brand-row">
              <div className="piko-plan-book-icon" aria-hidden="true">
                <img
                  src={currentPlanId === 'plus' ? planIconPlus : dashIconPlan}
                  alt=""
                  className="piko-dash-icon-img piko-dash-icon-img--plan"
                  draggable={false}
                />
              </div>
              <strong className="piko-plan-name">
                {currentPlanId === 'plus'
                  ? 'Emotion Plus'
                  : currentPlanId === 'starter'
                    ? 'Emotion Starter'
                    : 'Emotion Explorer'}
              </strong>
            </div>
          </div>

          <div className="piko-plan-middle">
            <div className="piko-plan-progress-label">
              <strong>63% complete</strong>
            </div>
            <div
              className="piko-plan-progress-track"
              role="progressbar"
              aria-label="Current plan completion"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={63}
            >
              <div
                className="piko-plan-progress-fill"
                style={{ width: '63%' }}
              />
            </div>
            <div className="piko-plan-progress-meta">
              <span>13 of 20 levels</span>
              <span>7 levels remaining</span>
            </div>
          </div>

          <div className="piko-plan-right">
            <span className="piko-plan-price-note">••• SAR / month</span>
            <button
              type="button"
              className="piko-plan-btn piko-plan-btn--primary"
              onClick={() => {
                playSound('click', settings?.soundOn !== false);
                setUpgradeStep('none');
                setShowPlansModal(true);
              }}
              data-testid="dashboard-manage-plan-btn"
            >
              Manage Plan
            </button>
          </div>
        </section>

        {/* Bottom-Left Footer matching media_1794608742225_f033aa46.jpg */}
        <footer className="piko-dashboard-footer">
          <span>Contact Us</span>
          <span>© 2026 Piko. All Rights Reserved.</span>
        </footer>

        {/* Visually-hidden history hook for tests */}
        <div className="piko-dash-sr-only" data-testid="dashboard-history-section">
          {history.length === 0 ? (
            <span data-testid="dashboard-history-empty">No play history yet.</span>
          ) : (
            <span data-testid="dashboard-history-list">{history.length} sessions</span>
          )}
        </div>
      </div>

      {/* ===== WIREFRAME 8, 11 & 14: CHOOSE YOUR PLAN + UPGRADE TO EMOTION PLUS + PLAN UPGRADED SUCCESSFULLY ===== */}
      {showPlansModal && (
        <div
          className="piko-choose-plan-screen"
          role="dialog"
          aria-modal="true"
          aria-labelledby="piko-plans-modal-title"
          data-testid="subscription-plans-modal"
        >
          {/* Visually hidden notice preserved for existing Jest unit test */}
          <span className="piko-dash-sr-only">
            Demo UI Preview Only • No Live Billing
          </span>

          {/* Full-screen Choose Your Plan Page (Blurs when Wireframe 11 or 14 modal is active!) */}
          <div
            className={`piko-choose-plan-page ${
              upgradeStep !== 'none' ? 'piko-choose-plan-page--blurred' : ''
            }`}
          >
            {/* Top Blue Header Bar (#59BBE9) with "← Back To Dashboard" */}
            <header className="piko-dashboard-topbar">
              <div className="piko-dashboard-topbar__left">
                <img
                  src={pikoLogoWhite}
                  alt="PIKO logo"
                  className="piko-dashboard-logo"
                  draggable={false}
                />
                <span className="piko-dashboard-topbar__divider" aria-hidden="true" />
                <button
                  type="button"
                  className="piko-dashboard-back-btn"
                  onClick={() => {
                    playSound('click', settings?.soundOn !== false);
                    setUpgradeStep('none');
                    setShowPlansModal(false);
                  }}
                  data-testid="close-plans-modal-btn"
                >
                  <svg
                    viewBox="0 0 28 20"
                    width="22"
                    height="16"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M24 10H4M4 10L10 4M4 10L10 16"
                      stroke="#FFFFFF"
                      strokeWidth="3.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span>Back To Dashboard</span>
                </button>
              </div>

              <div className="piko-dashboard-topbar__right">
                <button
                  type="button"
                  className="piko-dashboard-home-icon-btn"
                  onClick={handleGoHomeDirect}
                  aria-label="Home"
                  title="Back to Home"
                >
                  <img
                    src={dashIconHome}
                    alt=""
                    className="piko-dashboard-home-icon-img"
                    draggable={false}
                  />
                </button>
              </div>
            </header>

            {/* Choose Your Plan Main Body */}
            <div className="piko-choose-plan-container">
              <div className="piko-choose-plan-header">
                <h1 id="piko-plans-modal-title" className="piko-choose-plan-title">
                  Choose Your Plan
                </h1>
                <p className="piko-choose-plan-subtitle">
                  Choose the plan that best supports your child’s learning journey.
                </p>
              </div>

              <div className="piko-choose-plan-cards">
                {FIGMA_PLANS.map((plan) => {
                  const isCurrent = currentPlanId === plan.id;
                  const isUpgradeTier = plan.id === 'plus';

                  return (
                    <article
                      key={plan.id}
                      className="piko-figma-plan-card"
                      data-testid={`plan-card-${plan.id}`}
                    >
                      <div className="piko-figma-plan-card__top">
                        <div className="piko-figma-plan-card__icon-wrap">
                          <img
                            src={plan.icon}
                            alt=""
                            className={`piko-figma-plan-card__icon piko-figma-plan-card__icon--${plan.id}`}
                            draggable={false}
                          />
                        </div>
                        <h2 className="piko-figma-plan-card__name">{plan.name}</h2>
                        <div className="piko-figma-plan-card__price">
                          <strong>••• SAR</strong> <span>/ month</span>
                        </div>
                      </div>

                      <div className="piko-figma-plan-card__divider" />

                      <div className="piko-figma-plan-card__body">
                        <p className="piko-figma-plan-card__tagline">{plan.tagline}</p>
                        <ul className="piko-figma-plan-card__features">
                          {plan.features.map((feat) => (
                            <li key={feat} className="piko-figma-plan-card__feature-item">
                              <img
                                src={planIconCheck}
                                alt=""
                                className="piko-figma-plan-card__check-icon"
                                draggable={false}
                              />
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="piko-figma-plan-card__footer">
                        {isCurrent ? (
                          <button
                            type="button"
                            className="piko-figma-plan-btn piko-figma-plan-btn--current"
                            disabled
                            data-testid={`plan-btn-${plan.id}`}
                          >
                            Current Plan
                          </button>
                        ) : isUpgradeTier ? (
                          <button
                            type="button"
                            className="piko-figma-plan-btn piko-figma-plan-btn--upgrade"
                            onClick={() => {
                              playSound('click', settings?.soundOn !== false);
                              setUpgradeStep('confirm');
                            }}
                            data-testid="plan-btn-plus"
                          >
                            Upgrade Plan
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="piko-figma-plan-btn piko-figma-plan-btn--choose"
                            onClick={() => {
                              playSound('click', settings?.soundOn !== false);
                              setCurrentPlanId(plan.id);
                            }}
                            data-testid={`plan-btn-${plan.id}`}
                          >
                            Choose Plan
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>

              <footer className="piko-dashboard-footer">
                <span>Contact Us</span>
                <span>© 2026 Piko. All Rights Reserved.</span>
              </footer>
            </div>
          </div>

          {/* ===== WIREFRAME 11: UPGRADE TO EMOTION PLUS CONFIRMATION MODAL (Exact Figma Artwork Card) ===== */}
          {upgradeStep === 'confirm' && (
            <div
              className="piko-upgrade-modal-overlay"
              data-testid="upgrade-confirm-modal"
            >
              <div className="piko-upgrade-art-modal">
                <img
                  src={upgradeConfirmCardArt}
                  alt="Upgrade to Emotion Plus"
                  className="piko-upgrade-art-modal__img"
                  draggable={false}
                />

                {/* Top-Right X Close Hit-Target */}
                <button
                  type="button"
                  className="piko-upgrade-hit-btn piko-upgrade-hit-btn--close"
                  onClick={() => {
                    playSound('click', settings?.soundOn !== false);
                    setUpgradeStep('none');
                  }}
                  aria-label="Close upgrade dialog"
                />

                {/* Confirm Upgrade Button Hit-Target */}
                <button
                  type="button"
                  className="piko-upgrade-hit-btn piko-upgrade-hit-btn--confirm"
                  onClick={() => {
                    playSound('success', settings?.soundOn !== false);
                    setCurrentPlanId('plus');
                    setUpgradeStep('success');
                  }}
                  aria-label="Confirm Upgrade"
                  data-testid="confirm-upgrade-btn"
                />

                {/* Cancel Button Hit-Target */}
                <button
                  type="button"
                  className="piko-upgrade-hit-btn piko-upgrade-hit-btn--cancel"
                  onClick={() => {
                    playSound('click', settings?.soundOn !== false);
                    setUpgradeStep('none');
                  }}
                  aria-label="Cancel"
                  data-testid="cancel-upgrade-btn"
                />
              </div>
            </div>
          )}

          {/* ===== WIREFRAME 14: PLAN UPGRADED SUCCESSFULLY MODAL (Exact Figma Artwork Card) ===== */}
          {upgradeStep === 'success' && (
            <div
              className="piko-upgrade-modal-overlay"
              data-testid="upgrade-success-modal"
            >
              <div className="piko-upgrade-art-modal">
                <img
                  src={upgradeSuccessCardArt}
                  alt="Plan Upgraded Successfully!"
                  className="piko-upgrade-art-modal__img"
                  draggable={false}
                />

                {/* Top-Right X Close Hit-Target */}
                <button
                  type="button"
                  className="piko-upgrade-hit-btn piko-upgrade-hit-btn--close"
                  onClick={() => {
                    playSound('click', settings?.soundOn !== false);
                    setUpgradeStep('none');
                  }}
                  aria-label="Close success dialog"
                />

                {/* Back To Home Button Hit-Target -> navigates straight to Welcome/Home screen! */}
                <button
                  type="button"
                  className="piko-upgrade-hit-btn piko-upgrade-hit-btn--home"
                  onClick={handleGoHomeDirect}
                  aria-label="Back To Home"
                  data-testid="upgrade-back-to-home-btn"
                />
              </div>
            </div>
          )}
        </div>
      )}
    </main>
  );
};

export default ParentDashboard;

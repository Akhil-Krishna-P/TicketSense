import { useEffect, useMemo, useState } from 'react';
import './App.css';

const API_URL = 'http://127.0.0.1:5000/api/classify';
const MAX_CHARS = 2000;

function getInitialThemePreference() {
  try {
    const savedPreference = window.localStorage.getItem('ticketsense-theme');
    if (['system', 'light', 'dark'].includes(savedPreference)) {
      return savedPreference;
    }
  } catch {
    // If storage is unavailable, fall back to the operating-system preference.
  }
  return 'system';
}

function getSystemTheme() {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

const CATEGORY_ORDER = [
  'Account Access',
  'Technical Support',
  'Billing',
];

const CATEGORY_META = {
  'Account Access': {
    icon: 'lock_open',
    className: 'account',
  },
  Billing: {
    icon: 'receipt_long',
    className: 'billing',
  },
  'Technical Support': {
    icon: 'terminal',
    className: 'technical',
  },
};

const EXAMPLES = [
  {
    id: 'login',
    label: 'Login Issue',
    icon: 'lock_reset',
    text: "I am unable to log in to my account even after resetting my password multiple times. It keeps saying 'Session expired, please try again later'.",
  },
  {
    id: 'billing',
    label: 'Billing Problem',
    icon: 'receipt_long',
    text: 'Our team was double billed for the enterprise subscription. Please review the duplicate charge on our credit card and process a refund.',
  },
  {
    id: 'technical',
    label: 'Technical Issue',
    icon: 'terminal',
    text: 'The application export keeps timing out when I try to download a report. The page remains stuck in a loading state and no file is generated.',
  },
];

function App() {
  const [ticketText, setTicketText] = useState('');
  const [result, setResult] = useState(null);
  const [status, setStatus] = useState('empty');
  const [error, setError] = useState('');
  const [latency, setLatency] = useState(null);
  const [expandedSteps, setExpandedSteps] = useState({});
  const [themePreference, setThemePreference] = useState(getInitialThemePreference);
  const [systemTheme, setSystemTheme] = useState(getSystemTheme);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);

  const activeTheme = themePreference === 'system' ? systemTheme : themePreference;

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleSystemThemeChange = (event) => {
      setSystemTheme(event.matches ? 'dark' : 'light');
    };

    setSystemTheme(mediaQuery.matches ? 'dark' : 'light');
    mediaQuery.addEventListener?.('change', handleSystemThemeChange);

    return () => {
      mediaQuery.removeEventListener?.('change', handleSystemThemeChange);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = activeTheme;
    document.documentElement.style.colorScheme = activeTheme;
  }, [activeTheme]);

  function selectTheme(preference) {
    setThemePreference(preference);
    setThemeMenuOpen(false);

    try {
      if (preference === 'system') {
        window.localStorage.removeItem('ticketsense-theme');
      } else {
        window.localStorage.setItem('ticketsense-theme', preference);
      }
    } catch {
      // The selected theme still applies for this session if storage is unavailable.
    }
  }

  const characterCount = ticketText.length;
  const isOverLimit = characterCount > MAX_CHARS;

  const probabilityRows = useMemo(() => {
    if (!result?.probabilities) return [];

    return CATEGORY_ORDER.map((category) => ({
      category,
      probability: Number(result.probabilities[category] ?? 0),
      ...CATEGORY_META[category],
    }));
  }, [result]);

  const confidenceLabel = useMemo(() => {
    if (!result) return '';
    if (result.confidence >= 85) return 'High confidence';
    if (result.confidence >= 60) return 'Moderate confidence';
    return 'Lower confidence · Review recommended';
  }, [result]);

  function toggleStep(stepId) {
    setExpandedSteps((current) => ({
      ...current,
      [stepId]: !current[stepId],
    }));
  }

  function handleTextChange(event) {
    setTicketText(event.target.value);
    setError('');
    if (status === 'error') setStatus('empty');
  }

  function loadExample(exampleText) {
    setTicketText(exampleText);
    setError('');
    setResult(null);
    setLatency(null);
    setStatus('empty');
  }

  function clearForm() {
    setTicketText('');
    setResult(null);
    setError('');
    setLatency(null);
    setStatus('empty');
  }

  async function handleClassify(event) {
    event.preventDefault();
    const text = ticketText.trim();

    if (!text) {
      setError('Please enter a support ticket message.');
      setStatus('error');
      return;
    }

    if (text.length > MAX_CHARS) {
      setError(`Ticket message cannot exceed ${MAX_CHARS.toLocaleString()} characters.`);
      setStatus('error');
      return;
    }

    setError('');
    setResult(null);
    setLatency(null);
    setStatus('loading');

    const startedAt = performance.now();

    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text }),
      });

      const data = await response.json();
      const elapsed = Math.round(performance.now() - startedAt);

      if (!response.ok || !data.success) {
        throw new Error(data.error || 'The classification request could not be completed.');
      }

      if (!data.category || typeof data.confidence !== 'number' || !data.probabilities) {
        throw new Error('The server returned an incomplete classification result.');
      }

      setResult(data);
      setLatency(elapsed);
      setStatus('result');
    } catch (requestError) {
      setError(
        requestError instanceof TypeError
          ? 'Could not connect to the Flask API. Check that the backend is running at 127.0.0.1:5000.'
          : requestError.message
      );
      setStatus('error');
    }
  }

  const predictedMeta = result ? CATEGORY_META[result.category] : null;

  return (
    <div className="app-shell">
 

      <header className="topbar">
        <div className="topbar-inner">
          <a className="brand" href="#top" aria-label="TicketSense home">
            <img className="brand-mark" src="/ticketsense-logo.png" alt=""/>
            <span>TicketSense</span>
          </a>
          <div className="topbar-actions">
            <div className="model-status" role="status" aria-label="Machine learning model ready">
              <span className="status-pulse" />
              <span>Model Ready</span>
            </div>
            <div className="theme-control">
              <button
                className="theme-toggle"
                type="button"
                aria-label={`Color theme: ${themePreference}. Open theme options.`}
                aria-haspopup="menu"
                aria-expanded={themeMenuOpen}
                title={`Theme: ${themePreference === 'system' ? `System (${activeTheme})` : themePreference}`}
                onClick={() => setThemeMenuOpen((open) => !open)}
              >
                <span className="material-symbols-outlined" aria-hidden="true">
                  {activeTheme === 'dark' ? 'dark_mode' : 'light_mode'}
                </span>
                <span className="theme-toggle-label">Theme</span>
                <span className="material-symbols-outlined theme-toggle-chevron" aria-hidden="true">expand_more</span>
              </button>
              {themeMenuOpen && (
                <div className="theme-menu" role="menu" aria-label="Choose color theme">
                  <button className={themePreference === 'system' ? 'theme-option is-selected' : 'theme-option'} type="button" role="menuitemradio" aria-checked={themePreference === 'system'} onClick={() => selectTheme('system')}>
                    <span className="material-symbols-outlined" aria-hidden="true">computer</span>
                    <span>System</span>
                    {themePreference === 'system' && <span className="material-symbols-outlined theme-option-check" aria-hidden="true">check</span>}
                  </button>
                  <button className={themePreference === 'light' ? 'theme-option is-selected' : 'theme-option'} type="button" role="menuitemradio" aria-checked={themePreference === 'light'} onClick={() => selectTheme('light')}>
                    <span className="material-symbols-outlined" aria-hidden="true">light_mode</span>
                    <span>Light</span>
                    {themePreference === 'light' && <span className="material-symbols-outlined theme-option-check" aria-hidden="true">check</span>}
                  </button>
                  <button className={themePreference === 'dark' ? 'theme-option is-selected' : 'theme-option'} type="button" role="menuitemradio" aria-checked={themePreference === 'dark'} onClick={() => selectTheme('dark')}>
                    <span className="material-symbols-outlined" aria-hidden="true">dark_mode</span>
                    <span>Dark</span>
                    {themePreference === 'dark' && <span className="material-symbols-outlined theme-option-check" aria-hidden="true">check</span>}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="page-container" id="top">
        <section className="intro-section">
          <div className="intro-copy">
            <p className="eyebrow">SUPPORT OPERATIONS</p>
            <h1>Support Ticket Classifier</h1>
            <p className="intro-description">
              Classify incoming customer support messages into the right category using machine learning to streamline routing and response times.
            </p>
          </div>
          <div className="metadata-pills" aria-label="Model information">
            <div className="metadata-pill">
              <span className="metadata-dot" />
              <span>Categories: <strong>Account Access · Billing · Technical Support</strong></span>
            </div>
            <div className="metadata-pill">
              <span className="material-symbols-outlined metadata-icon">memory</span>
              <span>Engine: <strong>TF-IDF + Logistic Regression</strong></span>
            </div>
          </div>
        </section>

        <section className="workspace-grid" aria-label="Ticket classification workspace">
          <form className="panel input-panel" onSubmit={handleClassify}>
            <div className="panel-heading">
              <div>
                <div className="panel-title-row">
                  <span className="material-symbols-outlined panel-icon">edit_note</span>
                  <h2>Customer Message</h2>
                </div>
                <p className="panel-description">
                  Enter raw customer submission text, or load a scenario from typical triage queues below.
                </p>
              </div>
              <span className={`character-counter ${isOverLimit ? 'counter-error' : ''}`}>
                {characterCount.toLocaleString()} / {MAX_CHARS.toLocaleString()}
              </span>
            </div>

            <div className="examples-block">
              <span className="field-label">TRY AN EXAMPLE SCENARIO:</span>
              <div className="example-buttons">
                {EXAMPLES.map((example) => (
                  <button
                    className="example-button"
                    key={example.id}
                    type="button"
                    onClick={() => loadExample(example.text)}
                  >
                    <span className="material-symbols-outlined" aria-hidden="true">{example.icon}</span>
                    {example.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="sr-only" htmlFor="ticket-message">Customer support ticket message</label>
            <textarea
              id="ticket-message"
              className="ticket-textarea"
              placeholder="Describe the customer's issue here..."
              value={ticketText}
              onChange={handleTextChange}
              maxLength={MAX_CHARS + 1}
              aria-describedby={error ? 'input-error' : 'input-hint'}
            />
            <div className="input-footer">
              <span id="input-hint" className="input-hint">Ticket text is processed locally by your Flask classification API.</span>
              {isOverLimit && <span className="inline-error">Character limit exceeded.</span>}
            </div>

            {error && (
              <div className="error-message" id="input-error" role="alert">
                <span className="material-symbols-outlined">error</span>
                {error}
              </div>
            )}

            <div className="form-actions">
              <button className="clear-button" type="button" onClick={clearForm} disabled={!ticketText && !result && !error}>
                <span className="material-symbols-outlined">backspace</span>
                Clear
              </button>
              <button className="classify-button" type="submit" disabled={status === 'loading' || isOverLimit}>
                {status === 'loading' ? (
                  <>
                    <span className="button-spinner" />
                    Analyzing...
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined">auto_awesome</span>
                    Classify Ticket
                  </>
                )}
              </button>
            </div>
          </form>

          <section className="panel result-panel" aria-live="polite" aria-busy={status === 'loading'}>
            <div className="result-panel-heading">
              <div className="panel-title-row">
                <span className="material-symbols-outlined panel-icon">analytics</span>
                <h2>Classification Result</h2>
              </div>
              <span className={`result-status status-${status}`}>
                <span className="status-dot" />
                {status === 'loading' ? 'Classifying...' : status === 'result' ? 'Prediction Complete' : status === 'error' ? 'Needs Attention' : 'Awaiting Input'}
              </span>
            </div>

            {status === 'empty' && (
              <div className="result-placeholder">
                <span className="placeholder-icon material-symbols-outlined">search_insights</span>
                <h3>Your classification result will appear here</h3>
                <p>Enter a support message or select an example from the left panel, then click Classify Ticket to analyze.</p>
                <div className="placeholder-categories">
                  {CATEGORY_ORDER.map((category) => (
                    <span key={category}>{category}</span>
                  ))}
                </div>
              </div>
            )}

            {status === 'loading' && (
              <div className="result-placeholder loading-placeholder">
                <span className="large-spinner" />
                <h3>Analyzing support ticket...</h3>
                <p>Sending message to the Flask API and evaluating category probabilities.</p>
              </div>
            )}

            {status === 'error' && (
              <div className="result-placeholder error-placeholder">
                <span className="placeholder-icon material-symbols-outlined">error_outline</span>
                <h3>Classification could not be completed</h3>
                <p>Check the message and make sure the Flask backend is running, then try again.</p>
              </div>
            )}

            {status === 'result' && result && (
              <div className="result-content">
                <div className={`prediction-card ${predictedMeta?.className || ''}`}>
                  <div className="prediction-main">
                    <span className="field-label">PREDICTED CATEGORY</span>
                    <div className="prediction-category">
                      <span className="prediction-icon material-symbols-outlined">{predictedMeta?.icon || 'sell'}</span>
                      <strong>{result.category}</strong>
                    </div>
                  </div>
                  <div className="confidence-value">
                    <span className="field-label">CONFIDENCE</span>
                    <strong>{result.confidence.toFixed(2)}%</strong>
                  </div>
                </div>

                <div className="confidence-section">
                  <div className="confidence-label-row">
                    <span>Model confidence (estimated)</span>
                    <strong>{confidenceLabel}</strong>
                  </div>
                  <div className="progress-track confidence-track">
                    <div className="progress-fill confidence-fill" style={{ width: `${Math.min(100, Math.max(0, result.confidence))}%` }} />
                  </div>
                </div>

                <div className="probabilities-section">
                  <div className="probabilities-heading">
                    <span className="field-label">CATEGORY PROBABILITIES</span>
                    <span className="probability-sum">Sum: {probabilityRows.reduce((sum, row) => sum + row.probability, 0).toFixed(2)}%</span>
                  </div>
                  <div className="probability-list">
                    {probabilityRows.map((row) => (
                      <div className={`probability-card ${row.className} ${row.category === result.category ? 'is-winner' : ''}`} key={row.category}>
                        <div className="probability-card-heading">
                          <span className="probability-category-name">
                            <span className="probability-dot" />
                            {row.category}
                          </span>
                          <strong>{row.probability.toFixed(2)}%</strong>
                        </div>
                        <div className="progress-track">
                          <div className="progress-fill" style={{ width: `${Math.min(100, Math.max(0, row.probability))}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="api-telemetry">
                  <span><span className="material-symbols-outlined">check_circle</span> POST /api/classify · 200 OK</span>
                  <span>{latency ?? '—'} ms round trip</span>
                </div>
                <p className="confidence-note">Confidence represents the model's estimated probability for its selected category; it is not a guarantee of correctness.</p>
              </div>
            )}
          </section>
        </section>

        <section className="how-section" id="how-it-works">
          <div className="how-section-intro">
            <div className="section-heading">
              <span className="material-symbols-outlined panel-icon">schema</span>
              <h2>How Classification Works</h2>
            </div>
            <p className="how-section-description">
              Follow the three stages TicketSense uses to turn a support message into a category prediction.
            </p>
          </div>

          <div className="process-grid">
            <article className={`process-card ${expandedSteps.text ? 'is-expanded' : ''}`}>
              <button
                className="process-toggle"
                type="button"
                aria-expanded={Boolean(expandedSteps.text)}
                aria-controls="process-details-text"
                onClick={() => toggleStep('text')}
              >
                <span className="process-icon blue"><span className="material-symbols-outlined">function</span></span>
                <span className="process-heading-copy">
                  <span className="process-step-number">STEP 01</span>
                  <span className="process-title">Text Processing</span>
                  <span className="process-summary">
                    The ticket is converted into numerical features the model can analyse.
                  </span>
                </span>
                <span className={`process-chevron material-symbols-outlined ${expandedSteps.text ? 'is-open' : ''}`} aria-hidden="true">
                  expand_more
                </span>
              </button>
              {expandedSteps.text && (
                <div className="process-details" id="process-details-text">
                  <p>TicketSense passes the message through the TF-IDF vectorizer that was fitted on the training dataset.</p>
                  <ul>
                    <li>The vectorizer converts the text to lowercase and identifies individual words and two-word phrases (unigrams and bigrams).</li>
                    <li>It uses the vocabulary and inverse-document-frequency weights learned from the training tickets.</li>
                    <li>The result is a numerical feature vector that represents the message for the classifier.</li>
                  </ul>
                  <p className="process-note">The vectorizer applies what it learned during training; it does not learn from the new ticket.</p>
                </div>
              )}
            </article>

            <article className={`process-card ${expandedSteps.model ? 'is-expanded' : ''}`}>
              <button
                className="process-toggle"
                type="button"
                aria-expanded={Boolean(expandedSteps.model)}
                aria-controls="process-details-model"
                onClick={() => toggleStep('model')}
              >
                <span className="process-icon purple"><span className="material-symbols-outlined">model_training</span></span>
                <span className="process-heading-copy">
                  <span className="process-step-number">STEP 02</span>
                  <span className="process-title">Machine Learning</span>
                  <span className="process-summary">
                    Logistic Regression evaluates the features and selects the most likely category.
                  </span>
                </span>
                <span className={`process-chevron material-symbols-outlined ${expandedSteps.model ? 'is-open' : ''}`} aria-hidden="true">
                  expand_more
                </span>
              </button>
              {expandedSteps.model && (
                <div className="process-details" id="process-details-model">
                  <p>The numerical features are passed to the trained Logistic Regression classifier.</p>
                  <ul>
                    <li>During training, the classifier learned relationships between ticket features and their labelled categories.</li>
                    <li>For a new message, it uses those learned relationships to evaluate Account Access, Billing and Technical Support.</li>
                    <li>The category with the highest estimated probability becomes the prediction returned by the API.</li>
                  </ul>
                  <p className="process-note">The model is loaded from the saved training Pipeline when the Flask application starts.</p>
                </div>
              )}
            </article>

            <article className={`process-card ${expandedSteps.confidence ? 'is-expanded' : ''}`}>
              <button
                className="process-toggle"
                type="button"
                aria-expanded={Boolean(expandedSteps.confidence)}
                aria-controls="process-details-confidence"
                onClick={() => toggleStep('confidence')}
              >
                <span className="process-icon blue"><span className="material-symbols-outlined">speed</span></span>
                <span className="process-heading-copy">
                  <span className="process-step-number">STEP 03</span>
                  <span className="process-title">Confidence Scoring</span>
                  <span className="process-summary">
                    The application displays the probability estimates for all three categories.
                  </span>
                </span>
                <span className={`process-chevron material-symbols-outlined ${expandedSteps.confidence ? 'is-open' : ''}`} aria-hidden="true">
                  expand_more
                </span>
              </button>
              {expandedSteps.confidence && (
                <div className="process-details" id="process-details-confidence">
                  <p>The Flask API uses the model's <code>predict_proba()</code> output to obtain a probability estimate for each category.</p>
                  <ul>
                    <li>The three estimates are returned to the React interface and displayed as category probability bars.</li>
                    <li>The highest estimate is shown as the confidence score beside the predicted category.</li>
                    <li>The displayed values are rounded to two decimal places.</li>
                  </ul>
                  <p className="process-note">This score is the model's estimated probability, not a guarantee that the prediction is correct.</p>
                </div>
              )}
            </article>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <span>© TicketSense · Support Ticket Classification</span>
          <span>Built with React, Python, Flask and Machine Learning.</span>
        </div>
      </footer>
    </div>
  );
}

export default App;

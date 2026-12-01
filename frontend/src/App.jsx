import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import './App.css';

const API_BASE = 'http://127.0.0.1:5000/api';
const MAX_CHARS = 2000;
const MAX_BATCH_ROWS = 500;
const REVIEW_THRESHOLD = 60;
const CATEGORY_ORDER = ['Account Access', 'Billing', 'Technical Support'];

const CATEGORY_META = {
  'Account Access': { icon: 'lock_open', className: 'account' },
  Billing: { icon: 'receipt_long', className: 'billing' },
  'Technical Support': { icon: 'terminal', className: 'technical' },
};

const EXAMPLES = [
  {
    id: 'login', label: 'Login Issue', icon: 'lock_reset',
    text: "I am unable to log in to my account even after resetting my password multiple times. It keeps saying 'Session expired, please try again later'.",
  },
  {
    id: 'billing', label: 'Billing Problem', icon: 'receipt_long',
    text: 'Our team was double billed for the enterprise subscription. Please review the duplicate charge on our credit card and process a refund.',
  },
  {
    id: 'technical', label: 'Technical Issue', icon: 'terminal',
    text: 'The application export keeps timing out when I try to download a report. The page remains stuck in a loading state and no file is generated.',
  },
];

function getInitialThemePreference() {
  try {
    const saved = window.localStorage.getItem('ticketsense-theme');
    if (['system', 'light', 'dark'].includes(saved)) return saved;
  } catch { /* Use system preference when local storage is unavailable. */ }
  return 'system';
}

function getSystemTheme() {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function csvCell(value) {
  let text = value == null ? '' : String(value);
  // Reduce spreadsheet formula-injection risk when users open exported CSV files.
  if (/^[\s]*[=+@\-\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function downloadCsv(filename, rows, columns) {
  const content = [
    columns.map(csvCell).join(','),
    ...rows.map((row) => columns.map((column) => csvCell(row[column])).join(',')),
  ].join('\r\n');
  const blob = new Blob(['\uFEFF', content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function App() {
  const [viewMode, setViewMode] = useState('single');
  const [ticketText, setTicketText] = useState('');
  const [result, setResult] = useState(null);
  const [status, setStatus] = useState('empty');
  const [error, setError] = useState('');
  const [latency, setLatency] = useState(null);
  const [explanation, setExplanation] = useState(null);
  const [explanationLoading, setExplanationLoading] = useState(false);
  const [expandedSteps, setExpandedSteps] = useState({});

  const [themePreference, setThemePreference] = useState(getInitialThemePreference);
  const [systemTheme, setSystemTheme] = useState(getSystemTheme);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);

  const [batchFile, setBatchFile] = useState(null);
  const [batchStatus, setBatchStatus] = useState('idle');
  const [batchError, setBatchError] = useState('');
  const [batchResult, setBatchResult] = useState(null);
  const [batchSearch, setBatchSearch] = useState('');
  const [batchCategory, setBatchCategory] = useState('All categories');
  const [batchReviewFilter, setBatchReviewFilter] = useState('all');
  const [batchSort, setBatchSort] = useState('row');
  const [expandedBatchRows, setExpandedBatchRows] = useState({});
  const [batchExplanations, setBatchExplanations] = useState({});
  const [explainingRow, setExplainingRow] = useState(null);
  const fileInputRef = useRef(null);

  const activeTheme = themePreference === 'system' ? systemTheme : themePreference;

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const update = (event) => setSystemTheme(event.matches ? 'dark' : 'light');
    setSystemTheme(media.matches ? 'dark' : 'light');
    media.addEventListener?.('change', update);
    return () => media.removeEventListener?.('change', update);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = activeTheme;
    document.documentElement.style.colorScheme = activeTheme;
  }, [activeTheme]);

  function selectTheme(preference) {
    setThemePreference(preference);
    setThemeMenuOpen(false);
    try {
      if (preference === 'system') window.localStorage.removeItem('ticketsense-theme');
      else window.localStorage.setItem('ticketsense-theme', preference);
    } catch { /* Theme selection remains active for the current session. */ }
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

  const predictedMeta = result ? CATEGORY_META[result.category] : null;
  const reviewThreshold = Number(result?.review_threshold ?? REVIEW_THRESHOLD);
  const lowConfidence = Boolean(result && (result.review_required ?? result.confidence < reviewThreshold));
  const confidenceLabel = !result ? '' : lowConfidence ? 'Review recommended' : result.confidence >= 85 ? 'High confidence' : 'Moderate confidence';

  const batchItems = batchResult?.results ?? [];
  const batchAnalytics = useMemo(() => {
    const count = batchItems.length;
    const categoryCounts = Object.fromEntries(CATEGORY_ORDER.map((category) => [category, 0]));
    batchItems.forEach((item) => { categoryCounts[item.category] = (categoryCounts[item.category] ?? 0) + 1; });
    const reviewCount = batchItems.filter((item) => item.review_required).length;
    const averageConfidence = count
      ? batchItems.reduce((sum, item) => sum + Number(item.confidence || 0), 0) / count
      : 0;
    return { count, categoryCounts, reviewCount, averageConfidence };
  }, [batchItems]);

  const filteredBatchItems = useMemo(() => {
    let items = [...batchItems];
    const query = batchSearch.trim().toLowerCase();
    if (query) {
      items = items.filter((item) => (
        item.text.toLowerCase().includes(query)
        || String(item.source_fields?.ticket_id ?? '').toLowerCase().includes(query)
        || String(item.source_fields?.id ?? '').toLowerCase().includes(query)
      ));
    }
    if (batchCategory !== 'All categories') items = items.filter((item) => item.category === batchCategory);
    if (batchReviewFilter === 'review') items = items.filter((item) => item.review_required);
    if (batchReviewFilter === 'clear') items = items.filter((item) => !item.review_required);
    if (batchSort === 'confidence-low') items.sort((a, b) => a.confidence - b.confidence);
    else if (batchSort === 'confidence-high') items.sort((a, b) => b.confidence - a.confidence);
    else if (batchSort === 'category') items.sort((a, b) => a.category.localeCompare(b.category));
    else items.sort((a, b) => a.row_number - b.row_number);
    return items;
  }, [batchItems, batchSearch, batchCategory, batchReviewFilter, batchSort]);

  function toggleStep(id) {
    setExpandedSteps((current) => ({ ...current, [id]: !current[id] }));
  }

  function handleTextChange(event) {
    setTicketText(event.target.value);
    setError('');
    setExplanation(null);
    if (status === 'error') setStatus('empty');
  }

  function loadExample(text) {
    setTicketText(text);
    setResult(null);
    setExplanation(null);
    setError('');
    setLatency(null);
    setStatus('empty');
  }

  function clearForm() {
    setTicketText('');
    setResult(null);
    setExplanation(null);
    setError('');
    setLatency(null);
    setStatus('empty');
  }

  async function requestClassification(text, explain = false) {
    const response = await fetch(`${API_BASE}/classify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, explain }),
    });
    const data = await response.json();
    if (!response.ok || !data.success) throw new Error(data.error || 'Classification request failed.');
    return data;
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
    setExplanation(null);
    setLatency(null);
    setStatus('loading');
    const started = performance.now();
    try {
      const data = await requestClassification(text, false);
      setResult(data);
      setLatency(Math.round(performance.now() - started));
      setStatus('result');
    } catch (requestError) {
      setError(requestError instanceof TypeError
        ? 'Could not connect to Flask. Check that the backend is running at 127.0.0.1:5000.'
        : requestError.message);
      setStatus('error');
    }
  }

  async function handleExplainSingle() {
    if (!result || !ticketText.trim()) return;
    if (explanation) {
      setExplanation(null);
      return;
    }
    setExplanationLoading(true);
    try {
      const data = await requestClassification(ticketText.trim(), true);
      setExplanation(data.explanation ?? null);
    } catch (requestError) {
      setExplanation({ message: requestError.message, supporting_terms: [], opposing_terms: [] });
    } finally {
      setExplanationLoading(false);
    }
  }

  function resetBatch() {
    setBatchFile(null);
    setBatchStatus('idle');
    setBatchError('');
    setBatchResult(null);
    setBatchSearch('');
    setBatchCategory('All categories');
    setBatchReviewFilter('all');
    setBatchSort('row');
    setExpandedBatchRows({});
    setBatchExplanations({});
    setExplainingRow(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function onBatchFileSelected(file) {
    setBatchError('');
    setBatchResult(null);
    setBatchExplanations({});
    if (!file) { setBatchFile(null); return; }
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setBatchFile(null);
      setBatchError('Please select a .csv file.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setBatchFile(null);
      setBatchError('The CSV must be 5 MB or smaller.');
      return;
    }
    setBatchFile(file);
  }

  async function handleBatchClassify() {
    if (!batchFile) {
      setBatchError('Choose a CSV file before starting batch classification.');
      return;
    }
    setBatchStatus('loading');
    setBatchError('');
    setBatchResult(null);
    const formData = new FormData();
    formData.append('file', batchFile);
    try {
      const response = await fetch(`${API_BASE}/classify/batch`, { method: 'POST', body: formData });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'Batch classification failed.');
      setBatchResult(data);
      setBatchStatus('complete');
    } catch (requestError) {
      setBatchStatus('error');
      setBatchError(requestError instanceof TypeError
        ? 'Could not connect to Flask. Check that the backend is running at 127.0.0.1:5000.'
        : requestError.message);
    }
  }

  function downloadSampleCsv() {
    const rows = [
      { ticket_id: 'TS-001', text: 'I cannot access my account because my password reset link has expired.' },
      { ticket_id: 'TS-002', text: 'My subscription payment was charged twice. Please review the duplicate charge.' },
      { ticket_id: 'TS-003', text: 'The application crashes whenever I try to export a report.' },
    ];
    downloadCsv('ticketsense-sample-tickets.csv', rows, ['ticket_id', 'text']);
  }

  function exportBatchResults(rowsToExport = batchItems, filename = 'ticketsense-classified-tickets.csv') {
    if (!rowsToExport.length) return;
    const sourceColumns = [...new Set(rowsToExport.flatMap((item) => Object.keys(item.source_fields ?? {})))];
    const outputRows = rowsToExport.map((item) => ({
      ...item.source_fields,
      predicted_category: item.category,
      confidence_percent: item.confidence,
      review_required: item.review_required ? 'Yes' : 'No',
      account_access_probability: item.probabilities['Account Access'] ?? '',
      billing_probability: item.probabilities.Billing ?? '',
      technical_support_probability: item.probabilities['Technical Support'] ?? '',
      source_row_number: item.row_number,
    }));
    const columns = [...sourceColumns, 'predicted_category', 'confidence_percent', 'review_required',
      'account_access_probability', 'billing_probability', 'technical_support_probability', 'source_row_number'];
    downloadCsv(filename, outputRows, columns);
  }

  async function handleExplainBatchRow(item) {
    const key = item.row_number;
    if (expandedBatchRows[key] && batchExplanations[key]) {
      setExpandedBatchRows((current) => ({ ...current, [key]: false }));
      return;
    }
    setExpandedBatchRows((current) => ({ ...current, [key]: true }));
    if (batchExplanations[key]) return;
    setExplainingRow(key);
    try {
      const data = await requestClassification(item.text, true);
      setBatchExplanations((current) => ({ ...current, [key]: data.explanation ?? null }));
    } catch (requestError) {
      setBatchExplanations((current) => ({ ...current, [key]: { message: requestError.message, supporting_terms: [], opposing_terms: [] } }));
    } finally {
      setExplainingRow(null);
    }
  }

  function explanationPanel(data) {
    if (!data) return null;
    return (
      <div className="explanation-panel">
        <p className="explanation-intro">{data.message}</p>
        <div className="explanation-columns">
          <div>
            <strong>Supporting features</strong>
            {data.supporting_terms?.length ? (
              <div className="term-list">{data.supporting_terms.map((term) => <span className="term-chip positive" key={term.term}>{term.term}</span>)}</div>
            ) : <p className="muted-small">No strong supporting terms found.</p>}
          </div>
          <div>
            <strong>Features pulling away</strong>
            {data.opposing_terms?.length ? (
              <div className="term-list">{data.opposing_terms.map((term) => <span className="term-chip negative" key={term.term}>{term.term}</span>)}</div>
            ) : <p className="muted-small">No strong opposing terms found.</p>}
          </div>
        </div>
        <p className="explanation-note">Feature contributions show how text features affect the selected class score. They are not causal explanations.</p>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <a className="brand" href="#top" aria-label="TicketSense home">
            <img className="brand-mark" src="/ticketsense-logo.png" alt="" />
            <span>TicketSense</span>
          </a>
          <div className="topbar-actions">
            <div className="model-status" role="status" aria-label="Machine learning model ready">
              <span className="status-pulse" /><span>Model Ready</span>
            </div>
            <div className="theme-control">
              <button className="theme-toggle" type="button" aria-label={`Color theme: ${themePreference}. Open theme options.`}
                aria-haspopup="menu" aria-expanded={themeMenuOpen}
                title={`Theme: ${themePreference === 'system' ? `System (${activeTheme})` : themePreference}`}
                onClick={() => setThemeMenuOpen((open) => !open)}>
                <span className="material-symbols-outlined" aria-hidden="true">{activeTheme === 'dark' ? 'dark_mode' : 'light_mode'}</span>
                <span className="theme-toggle-label">Theme</span>
                <span className="material-symbols-outlined theme-toggle-chevron" aria-hidden="true">expand_more</span>
              </button>
              {themeMenuOpen && (
                <div className="theme-menu" role="menu" aria-label="Choose color theme">
                  {['system', 'light', 'dark'].map((choice) => (
                    <button key={choice} className={themePreference === choice ? 'theme-option is-selected' : 'theme-option'}
                      type="button" role="menuitemradio" aria-checked={themePreference === choice} onClick={() => selectTheme(choice)}>
                      <span className="material-symbols-outlined" aria-hidden="true">{choice === 'system' ? 'computer' : choice === 'light' ? 'light_mode' : 'dark_mode'}</span>
                      <span>{choice[0].toUpperCase() + choice.slice(1)}</span>
                      {themePreference === choice && <span className="material-symbols-outlined theme-option-check" aria-hidden="true">check</span>}
                    </button>
                  ))}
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
            <p className="intro-description">Classify individual tickets or process a CSV of support requests. Review predictions, explore category patterns and export the results.</p>
          </div>
          <div className="metadata-pills" aria-label="Model information">
            <div className="metadata-pill"><span className="metadata-dot" /><span>Categories: <strong>Account Access · Billing · Technical Support</strong></span></div>
            <div className="metadata-pill"><span className="material-symbols-outlined metadata-icon">memory</span><span>Engine: <strong>TF-IDF + Logistic Regression</strong></span></div>
          </div>
        </section>

        <nav className="mode-tabs" aria-label="Classification mode">
          <button type="button" className={viewMode === 'single' ? 'mode-tab active' : 'mode-tab'} onClick={() => setViewMode('single')}>
            <span className="material-symbols-outlined">edit_note</span> Single Ticket
          </button>
          <button type="button" className={viewMode === 'batch' ? 'mode-tab active' : 'mode-tab'} onClick={() => setViewMode('batch')}>
            <span className="material-symbols-outlined">table_view</span> Batch Classification
          </button>
        </nav>

        {viewMode === 'single' && (
          <section className="workspace-grid" aria-label="Single ticket classification workspace">
            <form className="panel input-panel" onSubmit={handleClassify}>
              <div className="panel-heading">
                <div>
                  <div className="panel-title-row"><span className="material-symbols-outlined panel-icon">edit_note</span><h2>Customer Message</h2></div>
                  <p className="panel-description">Enter a support message or load an example scenario.</p>
                </div>
                <span className={`character-counter ${isOverLimit ? 'counter-error' : ''}`}>{characterCount.toLocaleString()} / {MAX_CHARS.toLocaleString()}</span>
              </div>
              <div className="examples-block">
                <span className="field-label">TRY AN EXAMPLE SCENARIO:</span>
                <div className="example-buttons">{EXAMPLES.map((example) => (
                  <button className="example-button" key={example.id} type="button" onClick={() => loadExample(example.text)}>
                    <span className="material-symbols-outlined" aria-hidden="true">{example.icon}</span>{example.label}
                  </button>
                ))}</div>
              </div>
              <label className="sr-only" htmlFor="ticket-message">Customer support ticket message</label>
              <textarea id="ticket-message" className="ticket-textarea" placeholder="Describe the customer's issue here..."
                value={ticketText} onChange={handleTextChange} maxLength={MAX_CHARS + 1} aria-describedby={error ? 'input-error' : 'input-hint'} />
              <div className="input-footer"><span id="input-hint" className="input-hint">Maximum {MAX_CHARS.toLocaleString()} characters.</span>{isOverLimit && <span className="inline-error">Character limit exceeded.</span>}</div>
              {error && <div className="error-message" id="input-error" role="alert"><span className="material-symbols-outlined">error</span>{error}</div>}
              <div className="form-actions">
                <button className="clear-button" type="button" onClick={clearForm} disabled={!ticketText && !result && !error}><span className="material-symbols-outlined">backspace</span>Clear</button>
                <button className="classify-button" type="submit" disabled={status === 'loading' || isOverLimit}>
                  {status === 'loading' ? <><span className="button-spinner" />Analyzing...</> : <><span className="material-symbols-outlined">auto_awesome</span>Classify Ticket</>}
                </button>
              </div>
            </form>

            <section className="panel result-panel" aria-live="polite" aria-busy={status === 'loading'}>
              <div className="result-panel-heading">
                <div className="panel-title-row"><span className="material-symbols-outlined panel-icon">analytics</span><h2>Classification Result</h2></div>
                <span className={`result-status status-${status}`}><span className="status-dot" />{status === 'loading' ? 'Classifying...' : status === 'result' ? 'Prediction Complete' : status === 'error' ? 'Needs Attention' : 'Awaiting Input'}</span>
              </div>
              {status === 'empty' && <div className="result-placeholder"><span className="placeholder-icon material-symbols-outlined">search_insights</span><h3>Your classification result will appear here</h3><p>Enter a support message and select Classify Ticket to analyse it.</p><div className="placeholder-categories">{CATEGORY_ORDER.map((category) => <span key={category}>{category}</span>)}</div></div>}
              {status === 'loading' && <div className="result-placeholder loading-placeholder"><span className="large-spinner" /><h3>Analysing support ticket...</h3><p>Evaluating the ticket against the three supported categories.</p></div>}
              {status === 'error' && <div className="result-placeholder error-placeholder"><span className="placeholder-icon material-symbols-outlined">error_outline</span><h3>Classification could not be completed</h3><p>{error || 'Check the message and backend, then try again.'}</p></div>}
              {status === 'result' && result && (
                <div className="result-content">
                  <div className={`prediction-card ${predictedMeta?.className || ''}`}>
                    <div className="prediction-main"><span className="field-label">PREDICTED CATEGORY</span><div className="prediction-category"><span className="prediction-icon material-symbols-outlined">{predictedMeta?.icon || 'sell'}</span><strong>{result.category}</strong></div></div>
                    <div className="confidence-value"><span className="field-label">CONFIDENCE</span><strong>{result.confidence.toFixed(2)}%</strong></div>
                  </div>
                  {lowConfidence && <div className="review-alert"><span className="material-symbols-outlined">flag</span><div><strong>Human review recommended</strong><p>Confidence is below the current {reviewThreshold.toFixed(0)}% review threshold. Please verify this prediction before using it for routing.</p></div></div>}
                  <div className="confidence-section"><div className="confidence-label-row"><span>Model confidence (estimated)</span><strong className={lowConfidence ? 'review-text' : ''}>{confidenceLabel}</strong></div><div className="progress-track confidence-track"><div className="progress-fill confidence-fill" style={{ width: `${Math.min(100, Math.max(0, result.confidence))}%` }} /></div></div>
                  <div className="probabilities-section"><div className="probabilities-heading"><span className="field-label">CATEGORY PROBABILITIES</span><span className="probability-sum">Sum: {probabilityRows.reduce((sum, row) => sum + row.probability, 0).toFixed(2)}%</span></div><div className="probability-list">{probabilityRows.map((row) => (
                    <div className={`probability-card ${row.className} ${row.category === result.category ? 'is-winner' : ''}`} key={row.category}>
                      <div className="probability-card-heading"><span className="probability-category-name"><span className="probability-dot" />{row.category}</span><strong>{row.probability.toFixed(2)}%</strong></div>
                      <div className="progress-track"><div className="progress-fill" style={{ width: `${Math.min(100, Math.max(0, row.probability))}%` }} /></div>
                    </div>
                  ))}</div></div>
                  <div className="result-actions"><button className="secondary-action" type="button" onClick={handleExplainSingle} disabled={explanationLoading}><span className="material-symbols-outlined">manage_search</span>{explanationLoading ? 'Analysing features...' : explanation ? 'Hide explanation' : 'Why this prediction?'}</button></div>
                  {explanation && explanationPanel(explanation)}
                  <div className="api-telemetry"><span><span className="material-symbols-outlined">check_circle</span> POST /api/classify · 200 OK</span><span>{latency ?? '—'} ms round trip</span></div>
                  <p className="confidence-note">Confidence is the model's estimated probability for its selected category, not a guarantee of correctness.</p>
                </div>
              )}
            </section>
          </section>
        )}

        {viewMode === 'batch' && (
          <section className="batch-workspace">
            <section className="panel batch-upload-panel">
              <div className="panel-heading"><div><div className="panel-title-row"><span className="material-symbols-outlined panel-icon">upload_file</span><h2>Upload support tickets</h2></div><p className="panel-description">Upload a CSV with a column named <code>text</code>. Optional columns such as ticket_id are retained in the export.</p></div></div>
              <div className="batch-upload-row">
                <div className="file-drop-area" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); onBatchFileSelected(event.dataTransfer.files?.[0]); }}>
                  <input ref={fileInputRef} id="batch-file" type="file" accept=".csv,text/csv" onChange={(event) => onBatchFileSelected(event.target.files?.[0])} />
                  <span className="material-symbols-outlined upload-cloud">cloud_upload</span>
                  <strong>{batchFile ? batchFile.name : 'Choose a CSV file'}</strong>
                  <span className="muted-small">{batchFile ? `${(batchFile.size / 1024).toFixed(1)} KB · Ready to process` : 'Drag and drop here, or browse · Up to 5 MB'}</span>
                  <label className="browse-button" htmlFor="batch-file">Browse files</label>
                </div>
                <div className="upload-guidance">
                  <strong>CSV requirements</strong>
                  <ul><li>Required column: <code>text</code></li><li>Maximum 500 ticket rows per upload</li><li>Maximum 2,000 characters per ticket</li><li>Blank or over-length rows are skipped and reported</li></ul>
                  <button className="text-action" type="button" onClick={downloadSampleCsv}><span className="material-symbols-outlined">download</span>Download sample CSV</button>
                </div>
              </div>
              {batchError && <div className="error-message" role="alert"><span className="material-symbols-outlined">error</span>{batchError}</div>}
              <div className="form-actions batch-actions">
                <button className="clear-button" type="button" onClick={resetBatch} disabled={!batchFile && !batchResult && !batchError}><span className="material-symbols-outlined">backspace</span>Reset</button>
                <button className="classify-button" type="button" onClick={handleBatchClassify} disabled={!batchFile || batchStatus === 'loading'}>
                  {batchStatus === 'loading' ? <><span className="button-spinner" />Processing tickets...</> : <><span className="material-symbols-outlined">database</span>Classify batch</>}
                </button>
              </div>
              {batchStatus === 'loading' && <p className="muted-small" role="status">Processing the uploaded messages with the saved model. Please keep this page open.</p>}
            </section>

            {batchStatus === 'complete' && batchResult && (
              <>
                <section className="batch-analytics-section">
                  <div className="batch-section-heading"><div><h2>Classification analytics</h2><p>Summary of the tickets processed in this upload.</p></div><button className="secondary-action export-button" type="button" onClick={() => exportBatchResults(batchItems)}><span className="material-symbols-outlined">download</span>Export classified CSV</button></div>
                  <div className="analytics-cards">
                    <article className="analytics-card"><span className="analytics-icon blue"><span className="material-symbols-outlined">task_alt</span></span><span className="analytics-label">Processed</span><strong>{batchResult.processed_count}</strong><small>of {batchResult.total_rows} input rows</small></article>
                    <article className="analytics-card"><span className="analytics-icon purple"><span className="material-symbols-outlined">speed</span></span><span className="analytics-label">Average confidence</span><strong>{batchAnalytics.averageConfidence.toFixed(1)}%</strong><small>Across classified tickets</small></article>
                    <article className="analytics-card warning-card"><span className="analytics-icon amber"><span className="material-symbols-outlined">flag</span></span><span className="analytics-label">Review recommended</span><strong>{batchAnalytics.reviewCount}</strong><small>Below {Number(batchResult.review_threshold).toFixed(0)}% confidence</small></article>
                    <article className="analytics-card"><span className="analytics-icon neutral"><span className="material-symbols-outlined">skip_next</span></span><span className="analytics-label">Skipped rows</span><strong>{batchResult.skipped_count}</strong><small>Blank or invalid ticket text</small></article>
                  </div>
                  <div className="category-analytics panel">
                    <div className="panel-title-row"><span className="material-symbols-outlined panel-icon">bar_chart</span><h3>Tickets by category</h3></div>
                    {CATEGORY_ORDER.map((category) => {
                      const count = batchAnalytics.categoryCounts[category] ?? 0;
                      const width = batchAnalytics.count ? (count / batchAnalytics.count) * 100 : 0;
                      return <div className="category-bar-row" key={category}><div className="category-bar-label"><span>{category}</span><strong>{count} <small>{batchAnalytics.count ? `(${(width).toFixed(1)}%)` : ''}</small></strong></div><div className="progress-track"><div className={`progress-fill category-fill ${CATEGORY_META[category].className}`} style={{ width: `${width}%` }} /></div></div>;
                    })}
                    {batchResult.skipped_count > 0 && (
                      <details className="skipped-details">
                        <summary>{batchResult.skipped_count} skipped rows — view details</summary>
                        <ul>{batchResult.skipped_rows.map((item) => <li key={item.row_number}>CSV row {item.row_number}: {item.reason}</li>)}</ul>
                      </details>
                    )}
                  </div>
                </section>

                <section className="panel results-table-panel">
                  <div className="batch-section-heading"><div><h2>Classified tickets</h2><p>{filteredBatchItems.length} of {batchItems.length} results shown.</p></div><button className="secondary-action export-button" type="button" onClick={() => exportBatchResults(filteredBatchItems, 'ticketsense-filtered-tickets.csv')} disabled={!filteredBatchItems.length}><span className="material-symbols-outlined">download</span>Export filtered CSV</button></div>
                  <div className="table-filters">
                    <label className="search-control"><span className="material-symbols-outlined">search</span><input value={batchSearch} onChange={(event) => setBatchSearch(event.target.value)} placeholder="Search ticket text or ID" /></label>
                    <label className="filter-control"><span className="sr-only">Filter by category</span><select value={batchCategory} onChange={(event) => setBatchCategory(event.target.value)}><option>All categories</option>{CATEGORY_ORDER.map((category) => <option key={category}>{category}</option>)}</select></label>
                    <label className="filter-control"><span className="sr-only">Filter by review status</span><select value={batchReviewFilter} onChange={(event) => setBatchReviewFilter(event.target.value)}><option value="all">All confidence levels</option><option value="review">Review recommended</option><option value="clear">No review flag</option></select></label>
                    <label className="filter-control"><span className="sr-only">Sort results</span><select value={batchSort} onChange={(event) => setBatchSort(event.target.value)}><option value="row">Original order</option><option value="confidence-low">Confidence: low to high</option><option value="confidence-high">Confidence: high to low</option><option value="category">Category A–Z</option></select></label>
                  </div>
                  <div className="table-scroll"><table className="results-table"><thead><tr><th>Row</th><th>Ticket message</th><th>Predicted category</th><th>Confidence</th><th>Review</th><th>Explain</th></tr></thead><tbody>
                    {filteredBatchItems.map((item) => (
                      <Fragment key={item.row_number}>
                        <tr key={`row-${item.row_number}`}>
                          <td className="row-number">{item.row_number}</td>
                          <td className="ticket-cell">{item.text}</td>
                          <td><span className={`category-tag ${CATEGORY_META[item.category]?.className || ''}`}>{item.category}</span></td>
                          <td className="confidence-cell">{Number(item.confidence).toFixed(2)}%</td>
                          <td>{item.review_required ? <span className="review-tag">Review</span> : <span className="clear-tag">Clear</span>}</td>
                          <td><button className="table-explain-button" type="button" onClick={() => handleExplainBatchRow(item)} disabled={explainingRow === item.row_number}>{explainingRow === item.row_number ? 'Loading…' : expandedBatchRows[item.row_number] ? 'Hide' : 'Explain'}</button></td>
                        </tr>
                        {expandedBatchRows[item.row_number] && <tr key={`explain-${item.row_number}`}><td colSpan="6">{batchExplanations[item.row_number] ? explanationPanel(batchExplanations[item.row_number]) : <span className="muted-small">Loading feature contributions…</span>}</td></tr>}
                      </Fragment>
                    ))}
                    {!filteredBatchItems.length && <tr><td colSpan="6" className="empty-table">No tickets match the selected filters.</td></tr>}
                  </tbody></table></div>
                </section>
              </>
            )}
          </section>
        )}

        <section className="how-section" id="how-it-works">
          <div className="how-section-intro"><div className="section-heading"><span className="material-symbols-outlined panel-icon">schema</span><h2>How Classification Works</h2></div><p className="how-section-description">Follow the three stages TicketSense uses to turn a support message into a category prediction.</p></div>
          <div className="process-grid">
            <article className={`process-card ${expandedSteps.text ? 'is-expanded' : ''}`}>
              <button className="process-toggle" type="button" aria-expanded={Boolean(expandedSteps.text)} aria-controls="process-details-text" onClick={() => toggleStep('text')}>
                <span className="process-icon blue"><span className="material-symbols-outlined">function</span></span><span className="process-heading-copy"><span className="process-step-number">STEP 01</span><span className="process-title">Text Processing</span><span className="process-summary">The ticket is converted into numerical features the model can analyse.</span></span><span className={`process-chevron material-symbols-outlined ${expandedSteps.text ? 'is-open' : ''}`}>expand_more</span>
              </button>
              {expandedSteps.text && <div className="process-details" id="process-details-text"><p>TicketSense passes the message through the TF-IDF vectorizer fitted on the training dataset.</p><ul><li>The vectorizer converts text to lowercase and identifies individual words and two-word phrases (unigrams and bigrams).</li><li>It uses vocabulary and inverse-document-frequency weights learned from the training tickets.</li><li>The result is a numerical feature vector for the classifier.</li></ul><p className="process-note">The vectorizer applies what it learned during training; it does not learn from a new ticket.</p></div>}
            </article>
            <article className={`process-card ${expandedSteps.model ? 'is-expanded' : ''}`}>
              <button className="process-toggle" type="button" aria-expanded={Boolean(expandedSteps.model)} aria-controls="process-details-model" onClick={() => toggleStep('model')}>
                <span className="process-icon purple"><span className="material-symbols-outlined">model_training</span></span><span className="process-heading-copy"><span className="process-step-number">STEP 02</span><span className="process-title">Machine Learning</span><span className="process-summary">Logistic Regression evaluates features and selects the most likely category.</span></span><span className={`process-chevron material-symbols-outlined ${expandedSteps.model ? 'is-open' : ''}`}>expand_more</span>
              </button>
              {expandedSteps.model && <div className="process-details" id="process-details-model"><p>The numerical features are passed to the trained Logistic Regression classifier.</p><ul><li>The classifier learned relationships between ticket features and labelled categories.</li><li>It evaluates Account Access, Billing and Technical Support for a new message.</li><li>The category with the highest estimated probability becomes the prediction.</li></ul><p className="process-note">The saved Pipeline is loaded when the Flask application starts.</p></div>}
            </article>
            <article className={`process-card ${expandedSteps.confidence ? 'is-expanded' : ''}`}>
              <button className="process-toggle" type="button" aria-expanded={Boolean(expandedSteps.confidence)} aria-controls="process-details-confidence" onClick={() => toggleStep('confidence')}>
                <span className="process-icon blue"><span className="material-symbols-outlined">speed</span></span><span className="process-heading-copy"><span className="process-step-number">STEP 03</span><span className="process-title">Confidence Scoring</span><span className="process-summary">The application displays probability estimates for all three categories.</span></span><span className={`process-chevron material-symbols-outlined ${expandedSteps.confidence ? 'is-open' : ''}`}>expand_more</span>
              </button>
              {expandedSteps.confidence && <div className="process-details" id="process-details-confidence"><p>The Flask API uses <code>predict_proba()</code> to obtain an estimate for each category.</p><ul><li>The estimates are returned to React as category probability bars.</li><li>The highest estimate is shown as the confidence score.</li><li>Predictions below the initial review threshold are flagged for human review.</li></ul><p className="process-note">Probability estimates are not guarantees of correctness and may not be calibrated.</p></div>}
            </article>
          </div>
        </section>
      </main>

      <footer className="site-footer"><div className="footer-inner"><span>© TicketSense · Support Ticket Classification</span><span>Built with React, Python, Flask and Machine Learning.</span></div></footer>
    </div>
  );
}

export default App;

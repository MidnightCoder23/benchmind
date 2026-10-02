import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import LastUpdatedLabel from '../../components/shared/LastUpdatedLabel';
import PaperTracker from './PaperTracker';

const suggestedTags = [
  'CRISPRa',
  'iPSC',
  'AAV',
  'STXBP1',
  'UBE3A',
  'CDKL5',
  'Brain Organoid',
  'Gene Therapy',
  'Electrophysiology',
  'Proteomics',
];

function makeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `paper_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function createDraft() {
  return {
    title: '',
    authors: '',
    year: '',
    journal: '',
    doi: '',
    abstract: '',
    notes: '',
    driveUrl: '',
  };
}

function normalizeText(value) {
  return String(value ?? '').trim();
}

function normalizeTagList(tags) {
  if (Array.isArray(tags)) {
    return tags
      .map((tag) => normalizeText(tag))
      .filter(Boolean);
  }

  if (typeof tags === 'string') {
    return tags
      .split(',')
      .map((tag) => normalizeText(tag))
      .filter(Boolean);
  }

  return [];
}

function normalizePaper(paper) {
  const base = paper || {};

  return {
    id: normalizeText(base.id) || makeId(),
    title: normalizeText(base.title) || 'Untitled paper',
    authors: normalizeText(base.authors),
    year: normalizeText(base.year),
    journal: normalizeText(base.journal),
    doi: normalizeText(base.doi),
    abstract: normalizeText(base.abstract),
    tags: normalizeTagList(base.tags),
    notes: normalizeText(base.notes),
    summary: normalizeText(base.summary),
    keyFindings: normalizeText(base.keyFindings),
    relevance: normalizeText(base.relevance),
    relatedTopics: normalizeTagList(base.relatedTopics),
    driveUrl: normalizeText(base.driveUrl),
    dateAdded: normalizeText(base.dateAdded) || new Date().toISOString(),
  };
}

function parseJsonResponse(text, expectArray) {
  const trimmed = String(text || '').trim();
  if (!trimmed) {
    throw new Error('Empty response');
  }

  try {
    return JSON.parse(trimmed);
  } catch {
    // continue
  }

  const start = expectArray ? trimmed.indexOf('[') : trimmed.indexOf('{');
  const end = expectArray ? trimmed.lastIndexOf(']') : trimmed.lastIndexOf('}');

  if (start >= 0 && end > start) {
    const candidate = trimmed.slice(start, end + 1);
    return JSON.parse(candidate);
  }

  throw new Error('Could not parse JSON response');
}

function buildCitationMeta(paper) {
  return [paper.authors, paper.year, paper.journal].filter(Boolean).join(' · ');
}

function buildRelatedContext(paper) {
  return [
    `Title: ${paper.title || 'Untitled paper'}`,
    paper.authors ? `Authors: ${paper.authors}` : '',
    paper.year ? `Year: ${paper.year}` : '',
    paper.journal ? `Journal: ${paper.journal}` : '',
    paper.doi ? `DOI: ${paper.doi}` : '',
    paper.abstract ? `Abstract:\n${paper.abstract}` : '',
    paper.summary ? `Summary:\n${paper.summary}` : '',
    paper.notes ? `Notes:\n${paper.notes}` : '',
    paper.tags?.length ? `Tags: ${paper.tags.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

function normalizeAiSummary(parsed) {
  if (!parsed || typeof parsed !== 'object') {
    return null;
  }

  return {
    summary: normalizeText(parsed.summary),
    keyFindings: normalizeText(parsed.keyFindings),
    relevance: normalizeText(parsed.relevance),
    relatedTopics: normalizeTagList(parsed.relatedTopics).slice(0, 6),
  };
}

function normalizeAiSuggestions(parsed) {
  if (!Array.isArray(parsed)) {
    return [];
  }

  return parsed
    .map((entry) => ({
      title: normalizeText(entry?.title) || 'Untitled paper',
      authors: normalizeText(entry?.authors),
      year: normalizeText(entry?.year),
      why: normalizeText(entry?.why),
    }))
    .filter((entry) => entry.title);
}

function formatAddedDate(dateString) {
  const parsed = new Date(dateString);
  if (Number.isNaN(parsed.getTime())) {
    return 'Recently added';
  }

  return parsed.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatDoiLink(doi) {
  const value = normalizeText(doi);
  if (!value) {
    return '';
  }

  if (/^https?:\/\//i.test(value)) {
    return value;
  }

  return `https://doi.org/${value.replace(/^doi:\s*/i, '')}`;
}

function PaperSummary({ paper, expanded, onToggle }) {
  if (!paper.summary) {
    return null;
  }

  return (
    <div className="research-summary-box">
      <button
        type="button"
        className="research-summary-toggle"
        onClick={onToggle}
      >
        {expanded ? 'Hide Summary' : 'Show Summary'}
      </button>
      {expanded ? (
        <div className="research-summary-content">
          <div className="research-summary-block">
            <strong>Summary</strong>
            <p>{paper.summary}</p>
          </div>
          {paper.keyFindings ? (
            <div className="research-summary-block">
              <strong>Key Findings</strong>
              <p style={{ whiteSpace: 'pre-wrap' }}>{paper.keyFindings}</p>
            </div>
          ) : null}
          {paper.relevance ? (
            <div className="research-summary-block">
              <strong>Relevance to your work</strong>
              <p style={{ whiteSpace: 'pre-wrap' }}>{paper.relevance}</p>
            </div>
          ) : null}
          {paper.relatedTopics?.length ? (
            <div className="research-summary-block">
              <strong>Related search terms</strong>
              <div className="research-chip-row" style={{ marginTop: '8px' }}>
                {paper.relatedTopics.map((topic) => (
                  <span key={topic} className="research-tag-chip">
                    {topic}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function RelatedPapersModal({ open, loading, error, sourcePaper, suggestions, onClose, onUseSuggestion }) {
  if (!open) {
    return null;
  }

  return (
    <div className="lab-modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="lab-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Related papers"
        onClick={(event) => event.stopPropagation()}
        style={{ maxWidth: '860px', width: 'min(860px, calc(100vw - 48px))' }}
      >
        <div className="lab-modal-header">
          <div>
            <h3>Find Related</h3>
            <p>
              {sourcePaper?.title || 'Selected paper'}
            </p>
          </div>
          <button type="button" className="back-button" onClick={onClose}>
            Close
          </button>
        </div>

        {loading ? (
          <div className="panel" style={{ margin: 0 }}>
            <p className="panel-copy">🧠 Analyzing paper...</p>
          </div>
        ) : error ? (
          <div className="panel" style={{ margin: 0 }}>
            <p className="panel-copy">{error}</p>
          </div>
        ) : (
          <div className="research-related-list">
            {suggestions.length === 0 ? (
              <div className="panel" style={{ margin: 0 }}>
                <p className="panel-copy">No related papers were returned.</p>
              </div>
            ) : (
              suggestions.map((suggestion, index) => (
                <article key={`${suggestion.title}-${index}`} className="research-related-card">
                  <div>
                    <h4>{suggestion.title}</h4>
                    <p className="research-muted-note">
                      {[suggestion.authors, suggestion.year].filter(Boolean).join(' · ') || 'Suggested paper'}
                    </p>
                  </div>
                  <p className="research-related-why">{suggestion.why}</p>
                  <button
                    type="button"
                    className="toolbar-button"
                    onClick={() => onUseSuggestion(suggestion)}
                  >
                    Add to library
                  </button>
                </article>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function ResearchPage() {
  const { user } = useAuth();
  const [activeSection, setActiveSection] = useState('paper-tracker');
  const [papers, setPapers] = useState([]);
  const [papersLoading, setPapersLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState('');
  const [sortBy, setSortBy] = useState('date');
  const [inputMode, setInputMode] = useState('abstract');
  const [draft, setDraft] = useState(() => createDraft());
  const [draftTags, setDraftTags] = useState([]);
  const [tagInput, setTagInput] = useState('');
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [noticeTone, setNoticeTone] = useState('success');
  const [expandedSummaries, setExpandedSummaries] = useState({});
  const [relatedOpen, setRelatedOpen] = useState(false);
  const [relatedLoading, setRelatedLoading] = useState(false);
  const [relatedError, setRelatedError] = useState('');
  const [relatedSuggestions, setRelatedSuggestions] = useState([]);
  const [relatedSourcePaper, setRelatedSourcePaper] = useState(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);

  useEffect(() => {
    async function fetchPapers() {
      setPapersLoading(true);
      const { data, error } = await supabase
        .from('papers')
        .select('*')
        .order('added_at', { ascending: false });
      if (!error && data) {
        setPapers(data.map(row => normalizePaper({
          id: row.id,
          title: row.title,
          authors: row.authors,
          year: row.year ? String(row.year) : '',
          journal: row.journal || '',
          doi: row.doi || '',
          abstract: row.abstract || '',
          tags: row.tags || [],
          notes: row.notes || '',
          summary: row.ai_summary?.summary || '',
          keyFindings: row.ai_summary?.keyFindings || '',
          relevance: row.ai_summary?.relevance || '',
          relatedTopics: row.ai_summary?.relatedTopics || [],
          driveUrl: row.drive_url || '',
          dateAdded: row.added_at || new Date().toISOString(),
        })));
        setLastUpdatedAt(new Date());
      } else {
        setLastUpdatedAt(null);
      }
      setPapersLoading(false);
    }
    fetchPapers();
  }, []);

  const uniqueTags = useMemo(() => {
    const tags = new Set();
    papers.forEach((paper) => {
      (paper.tags || []).forEach((tag) => tags.add(tag));
    });
    return Array.from(tags).sort((left, right) => left.localeCompare(right));
  }, [papers]);

  const visiblePapers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = papers.filter((paper) => {
      const tagMatch = !selectedTag || (paper.tags || []).includes(selectedTag);
      if (!tagMatch) {
        return false;
      }

      if (!query) {
        return true;
      }

      const haystack = [
        paper.title,
        paper.authors,
        paper.year,
        paper.journal,
        paper.doi,
        paper.abstract,
        paper.notes,
        ...(paper.tags || []),
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(query);
    });

    const sorted = [...filtered].sort((left, right) => {
      if (sortBy === 'year') {
        const leftYear = Number.parseInt(left.year, 10);
        const rightYear = Number.parseInt(right.year, 10);
        const leftValue = Number.isFinite(leftYear) ? leftYear : -Infinity;
        const rightValue = Number.isFinite(rightYear) ? rightYear : -Infinity;
        if (rightValue !== leftValue) {
          return rightValue - leftValue;
        }
      }

      const leftDate = new Date(left.dateAdded).getTime();
      const rightDate = new Date(right.dateAdded).getTime();
      return rightDate - leftDate;
    });

    return sorted;
  }, [papers, searchQuery, selectedTag, sortBy]);

  function addTag(tag) {
    const nextTag = normalizeText(tag);
    if (!nextTag) {
      return;
    }

    setDraftTags((current) => {
      if (current.some((item) => item.toLowerCase() === nextTag.toLowerCase())) {
        return current;
      }

      return [...current, nextTag];
    });
  }

  function removeTag(tag) {
    setDraftTags((current) => current.filter((item) => item.toLowerCase() !== tag.toLowerCase()));
  }

  function updateDraft(field, value) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  function resetDraft() {
    setDraft(createDraft());
    setDraftTags([]);
    setTagInput('');
    setInputMode('abstract');
  }

  function populateDraftFromSuggestion(suggestion) {
    setDraft({
      title: suggestion.title || '',
      authors: suggestion.authors || '',
      year: suggestion.year || '',
      journal: '',
      doi: '',
      abstract: '',
      notes: suggestion.why ? `Suggested by AI: ${suggestion.why}` : '',
      driveUrl: '',
    });
    setDraftTags([]);
    setTagInput('');
    setInputMode('abstract');
    setActiveSection('add-summarize');
    setNotice('Suggestion loaded into the add form.');
    setNoticeTone('success');
    setRelatedOpen(false);
  }

  async function savePaperRecord(summaryPayload = null, feedbackMessage = '', tone = 'success') {
    const tags = Array.from(new Set(draftTags.map((tag) => normalizeText(tag)).filter(Boolean)));
    const paper = normalizePaper({
      id: makeId(),
      title: draft.title.trim() || 'Untitled paper',
      authors: draft.authors.trim(),
      year: draft.year.trim(),
      journal: draft.journal.trim(),
      doi: draft.doi.trim(),
      abstract: draft.abstract.trim(),
      tags,
      notes: draft.notes.trim(),
      summary: summaryPayload?.summary || '',
      keyFindings: summaryPayload?.keyFindings || '',
      relevance: summaryPayload?.relevance || '',
      relatedTopics: summaryPayload?.relatedTopics || [],
      driveUrl: draft.driveUrl?.trim() || '',
      dateAdded: new Date().toISOString(),
    });

    const { data, error } = await supabase
      .from('papers')
      .insert([{
        user_id: user?.id,
        id: paper.id,
        title: paper.title,
        authors: paper.authors,
        year: paper.year ? parseInt(paper.year) : null,
        journal: paper.journal,
        doi: paper.doi,
        abstract: paper.abstract,
        tags: paper.tags,
        notes: paper.notes,
        ai_summary: summaryPayload ? {
          summary: summaryPayload.summary,
          keyFindings: summaryPayload.keyFindings,
          relevance: summaryPayload.relevance,
          relatedTopics: summaryPayload.relatedTopics,
        } : null,
        drive_url: paper.driveUrl || null,
      }])
      .select()
      .single();

    if (!error && data) {
      setPapers((current) => [paper, ...current]);
    }

    resetDraft();
    setSelectedTag('');
    setSearchQuery('');
    setNotice(feedbackMessage);
    setNoticeTone(tone);
    setActiveSection('my-papers');
  }

  async function handleSaveWithoutAi() {
    savePaperRecord(null, 'Paper saved.', 'success');
  }

  async function handleSummarizeWithAi() {
    const abstract = draft.abstract.trim();
    if (!abstract) {
      setNotice('Please paste an abstract before summarizing with AI.');
      setNoticeTone('warning');
      return;
    }

    setSummaryLoading(true);
    setNotice('');

    try {
      const promptText = `You are a neuroscience research assistant helping a graduate student in molecular and cellular integrative physiology. Analyze this paper abstract and respond ONLY with a JSON object (no markdown, no backticks, no explanation) with these exact fields:
{
  "summary": "2-3 sentence plain English summary",
  "keyFindings": "2-3 bullet points starting with •",
  "relevance": "1-2 sentences on relevance to CRISPRa, iPSC models, or STXBP1/UBE3A/CDKL5",
  "relatedTopics": ["4-6 search terms for related papers"]
}

Abstract:
${abstract}`;
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${import.meta.env.VITE_GEMINI_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: promptText }] }],
            generationConfig: { temperature: 0.3, maxOutputTokens: 1000 }
          })
        }
      );
      const data = await response.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const clean = rawText.replace(/```json|```/g, '').trim();
      const parsed = JSON.parse(clean);
      const summaryPayload = normalizeAiSummary(parsed);

      if (!summaryPayload) {
        throw new Error('Could not parse summary response');
      }

      savePaperRecord(summaryPayload, 'Paper saved with AI summary.', 'success');
    } catch (error) {
      savePaperRecord(null, 'AI analysis failed. Saved without summary.', 'warning');
    } finally {
      setSummaryLoading(false);
    }
  }

  function toggleSummary(paperId) {
    setExpandedSummaries((current) => ({
      ...current,
      [paperId]: !current[paperId],
    }));
  }

  async function updateNotes(paperId, notes) {
    await supabase.from('papers').update({ notes }).eq('id', paperId);
    setPapers((current) =>
      current.map((paper) => (paper.id === paperId ? { ...paper, notes } : paper))
    );
  }

  async function deletePaper(paperId) {
    await supabase.from('papers').delete().eq('id', paperId);
    setPapers((current) => current.filter((paper) => paper.id !== paperId));
    setExpandedSummaries((current) => {
      const next = { ...current };
      delete next[paperId];
      return next;
    });
  }

  async function handleFindRelated(paper) {
    console.log('Find Related called with paper:', paper);
    setRelatedSourcePaper(paper);
    setRelatedOpen(true);
    setRelatedLoading(true);
    setRelatedError('');
    setRelatedSuggestions([]);

    try {
      const promptText = `You are a research assistant. Based on this paper, suggest 5 related papers the researcher should read. Respond ONLY with a JSON array (no markdown, no backticks) of objects with fields: title, authors, year, why.

Paper summary: ${paper.summary || paper.abstract || `Title: ${paper.title || 'Untitled paper'}`}`;
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${import.meta.env.VITE_GEMINI_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: promptText }] }],
            generationConfig: { temperature: 0.3, maxOutputTokens: 1000 }
          })
        }
      );
      const data = await response.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const clean = rawText.replace(/```json|```/g, '').trim();
      const parsed = JSON.parse(clean);
      const suggestions = normalizeAiSuggestions(parsed).slice(0, 5);
      setRelatedSuggestions(suggestions);

      if (suggestions.length === 0) {
        setRelatedError('No related papers were returned.');
      }
    } catch (error) {
      console.log('Find Related error:', error);
      setRelatedError('Could not fetch related papers right now.');
    } finally {
      setRelatedLoading(false);
    }
  }

  function handleAddTagInput(event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      addTag(tagInput);
      setTagInput('');
    }
  }

  function renderMyPapers() {
    if (papersLoading) return <div className="panel"><p className="panel-copy">Loading papers...</p></div>;
    return (
      <section className="panel research-section-panel" aria-label="My papers">
        <div className="research-toolbar">
          <div className="research-toolbar-main">
            <label className="calc-field research-search">
              <span className="calc-field-label">Search papers</span>
              <input
                className="calc-input"
                type="text"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search by title, author, or tag..."
              />
            </label>

            <label className="calc-field research-sort">
              <span className="calc-field-label">Sort by</span>
              <select
                className="calc-select"
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value)}
              >
                <option value="date">Date Added</option>
                <option value="year">Year</option>
              </select>
            </label>
          </div>
        </div>

        <div className="research-filter-block">
          <span className="research-filter-label">Tags</span>
          <div className="research-chip-row">
            <button
              type="button"
              className={selectedTag === '' ? 'category-chip active' : 'category-chip'}
              onClick={() => setSelectedTag('')}
            >
              All
            </button>
            {uniqueTags.map((tag) => (
              <button
                key={tag}
                type="button"
                className={selectedTag === tag ? 'category-chip active' : 'category-chip'}
                onClick={() => setSelectedTag((current) => (current === tag ? '' : tag))}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>

        {visiblePapers.length === 0 ? (
          <div className="panel" style={{ margin: 0 }}>
            <p className="panel-copy">No papers saved yet — add your first paper in the Add / Summarize tab</p>
          </div>
        ) : (
          <div className="research-paper-grid">
            {visiblePapers.map((paper) => {
              const expanded = Boolean(expandedSummaries[paper.id]);
              const doiLink = formatDoiLink(paper.doi);

              return (
                <article key={paper.id} className="panel research-paper-card">
                  <div className="research-paper-header">
                    <div style={{ minWidth: 0 }}>
                      <h3 className="research-paper-title">{paper.title}</h3>
                      <div className="research-paper-meta">
                        <span>{buildCitationMeta(paper) || 'Unspecified details'}</span>
                        <span className="research-date-chip">{formatAddedDate(paper.dateAdded)}</span>
                      </div>
                    </div>
                  </div>

                  {doiLink ? (
                    <a href={doiLink} className="research-paper-doi" target="_blank" rel="noreferrer" style={{ marginRight: '8px' }}>
                      DOI: {paper.doi}
                    </a>
                  ) : null}

                  {paper.driveUrl && (
                    <a href={paper.driveUrl} target="_blank" rel="noopener noreferrer" className="toolbar-button" style={{ display: 'inline-block', marginBottom: '8px', textDecoration: 'none' }}>
                      Open in Drive →
                    </a>
                  )}

                  <div className="research-chip-row">
                    {paper.tags.map((tag) => (
                      <span key={tag} className="research-tag-chip">
                        {tag}
                      </span>
                    ))}
                  </div>

                  <PaperSummary
                    paper={paper}
                    expanded={expanded}
                    onToggle={() => toggleSummary(paper.id)}
                  />

                  <label className="calc-field calc-field-full">
                    <span className="calc-field-label">Notes</span>
                    <textarea
                      className="calc-input research-notes"
                      rows={3}
                      value={paper.notes}
                      onChange={(event) => updateNotes(paper.id, event.target.value)}
                      placeholder="Add lab notes, context, or links to this paper..."
                    />
                  </label>

                  <div className="research-paper-actions">
                    <button
                      type="button"
                      className="toolbar-button"
                      onClick={() => handleFindRelated(paper)}
                    >
                      Find Related
                    </button>
                    <button
                      type="button"
                      className="toolbar-button"
                      onClick={() => deletePaper(paper.id)}
                      style={{ borderColor: 'var(--color-red)', color: 'var(--color-red)' }}
                    >
                      Delete
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    );
  }

  function renderAddSummarize() {
    return (
      <section className="panel research-section-panel" aria-label="Add or summarize a paper">
        <div className="research-mode-toggle" role="tablist" aria-label="Paper input mode">
          <button
            type="button"
            className={inputMode === 'abstract' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
            onClick={() => setInputMode('abstract')}
          >
            Paste Abstract
          </button>
          <button
            type="button"
            className={inputMode === 'doi' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
            onClick={() => setInputMode('doi')}
          >
            Enter DOI
          </button>
        </div>

        {notice ? (
          <div
            className="research-notice"
            style={{
              borderColor:
                noticeTone === 'error'
                  ? 'var(--color-red)'
                  : noticeTone === 'warning'
                    ? 'var(--color-yellow)'
                    : 'var(--color-primary)',
              background:
                noticeTone === 'warning'
                  ? 'rgba(217, 119, 6, 0.08)'
                  : noticeTone === 'error'
                    ? 'rgba(220, 38, 38, 0.08)'
                    : 'var(--color-primary-light)',
            }}
          >
            {notice}
          </div>
        ) : null}

        <div className="research-form-shell">
          {inputMode === 'doi' ? (
            <label className="calc-field calc-field-full">
              <span className="calc-field-label">Enter DOI</span>
              <input
                className="calc-input"
                type="text"
                value={draft.doi}
                onChange={(event) => updateDraft('doi', event.target.value)}
                placeholder="e.g. 10.1038/s41586-021-03572-6"
              />
              <p className="research-muted-note" style={{ marginTop: '6px' }}>
                We&apos;ll use the abstract you provide — DOI is saved as a reference link.
              </p>
            </label>
          ) : (
            <label className="calc-field calc-field-full">
              <span className="calc-field-label">Paste Abstract</span>
              <textarea
                className="calc-input research-abstract"
                rows={8}
                value={draft.abstract}
                onChange={(event) => updateDraft('abstract', event.target.value)}
                placeholder="Paste the paper abstract here..."
              />
            </label>
          )}

          <div className="research-form-grid">
            <label className="calc-field">
              <span className="calc-field-label">Title</span>
              <input
                className="calc-input"
                type="text"
                value={draft.title}
                onChange={(event) => updateDraft('title', event.target.value)}
                placeholder="Paper title"
              />
            </label>
            <label className="calc-field">
              <span className="calc-field-label">Authors</span>
              <input
                className="calc-input"
                type="text"
                value={draft.authors}
                onChange={(event) => updateDraft('authors', event.target.value)}
                placeholder="Author list"
              />
            </label>
            <label className="calc-field">
              <span className="calc-field-label">Year</span>
              <input
                className="calc-input"
                type="text"
                inputMode="numeric"
                value={draft.year}
                onChange={(event) => updateDraft('year', event.target.value)}
                placeholder="2024"
              />
            </label>
            <label className="calc-field">
              <span className="calc-field-label">Journal</span>
              <input
                className="calc-input"
                type="text"
                value={draft.journal}
                onChange={(event) => updateDraft('journal', event.target.value)}
                placeholder="Journal name"
              />
            </label>
            <label className="calc-field calc-field-full">
              <span className="calc-field-label">DOI</span>
              <input
                className="calc-input"
                type="text"
                value={draft.doi}
                onChange={(event) => updateDraft('doi', event.target.value)}
                placeholder="Optional DOI or link"
              />
            </label>
            <label className="calc-field calc-field-full">
              <span className="calc-field-label">Google Drive Link (optional)</span>
              <input
                className="calc-input"
                type="url"
                value={draft.driveUrl}
                onChange={(event) => updateDraft('driveUrl', event.target.value)}
                placeholder="https://drive.google.com/file/d/..."
              />
            </label>
          </div>

          <div className="research-tags-shell">
            <label className="calc-field calc-field-full">
              <span className="calc-field-label">Tags</span>
              <input
                className="calc-input"
                type="text"
                value={tagInput}
                onChange={(event) => setTagInput(event.target.value)}
                onKeyDown={handleAddTagInput}
                placeholder="Type a tag and press Enter"
              />
            </label>
            {draftTags.length > 0 ? (
              <div className="research-chip-row">
                {draftTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    className="research-tag-chip research-tag-chip-removable"
                    onClick={() => removeTag(tag)}
                  >
                    {tag} ×
                  </button>
                ))}
              </div>
            ) : null}
            <div className="research-suggested-tags">
              {suggestedTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className="category-chip"
                  onClick={() => addTag(tag)}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          <label className="calc-field calc-field-full">
            <span className="calc-field-label">Notes</span>
            <textarea
              className="calc-input research-notes"
              rows={4}
              value={draft.notes}
              onChange={(event) => updateDraft('notes', event.target.value)}
              placeholder="Capture context, links, experimental notes, or ideas..."
            />
          </label>
        </div>

        <div className="lab-modal-actions" style={{ marginTop: '8px' }}>
          <button
            type="button"
            className="toolbar-button"
            onClick={handleSaveWithoutAi}
            disabled={summaryLoading}
          >
            Save without AI
          </button>
          <button
            type="button"
            className="toolbar-button"
            onClick={handleSummarizeWithAi}
            disabled={summaryLoading}
          >
            {summaryLoading ? '🧠 Analyzing paper...' : 'Summarize with AI ✨'}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="lab-section-panel research-page" aria-label="Research library">
      <div className="workspace-intro">
        <h2>Research</h2>
        <p>Keep papers, summaries, and follow-up ideas in one bench-side library.</p>
        <LastUpdatedLabel timestamp={lastUpdatedAt} />
      </div>

      <div className="lab-subnav" role="tablist" aria-label="Research sections">
        <button
          type="button"
          className={activeSection === 'paper-tracker' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => setActiveSection('paper-tracker')}
        >
          Paper Tracker
        </button>
        <button
          type="button"
          className={activeSection === 'my-papers' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => setActiveSection('my-papers')}
        >
          My Papers (AI)
        </button>
        <button
          type="button"
          className={activeSection === 'add-summarize' ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
          onClick={() => setActiveSection('add-summarize')}
        >
          Add / Summarize
        </button>
      </div>

      {activeSection === 'paper-tracker' ? (
        <PaperTracker />
      ) : activeSection === 'my-papers' ? (
        renderMyPapers()
      ) : (
        renderAddSummarize()
      )}

      <RelatedPapersModal
        open={relatedOpen}
        loading={relatedLoading}
        error={relatedError}
        sourcePaper={relatedSourcePaper}
        suggestions={relatedSuggestions}
        onClose={() => setRelatedOpen(false)}
        onUseSuggestion={populateDraftFromSuggestion}
      />
    </section>
  );
}

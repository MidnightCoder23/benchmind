import React, { useCallback, useState, useEffect } from 'react';
import DashboardShell from '../components/layout/DashboardShell';
import SplitPanel from '../components/layout/SplitPanel';
import CalculatorWorkspace from '../features/calculators/CalculatorWorkspace';
import CulturesTracker from '../features/cultures/CulturesTracker';
import LabPage from '../features/lab/LabPage';
import WeeklyPlanner from '../features/lab/WeeklyPlanner';
import HomePage from '../features/home/HomePage';
import ResearchPage from '../features/research/ResearchPage';
import LabTimers from '../features/timers/LabTimers';
import VirusStockRegistry from '../features/virusstocks/VirusStockRegistry';
import ProgressTracker from '../features/progress/ProgressTracker';
import VectorDesignTracker from '../features/vectordesign/VectorDesignTracker';

// New imports for Save to Drive feature
import { useAuth } from '../contexts/AuthContext';
import DriveFolderPicker from '../components/shared/DriveFolderPicker';
import { createSpreadsheet, writeSheetData } from '../lib/driveService';
import { supabase } from '../lib/supabase'; // Import Supabase client

export default function DashboardPage({
  timers,
  customTimer,
  customName,
  customMinutes,
  onToggle,
  onReset,
  onUpdateCustom,
}) {
  const [activeSection, setActiveSection] = useState('home');
  const [requestedCalculatorId, setRequestedCalculatorId] = useState(null);
  const [splitPanels, setSplitPanels] = useState([]);
  const [isSplitOpen, setIsSplitOpen] = useState(false);
  const [splitWidth, setSplitWidth] = useState(42);
  const [panelHeights, setPanelHeights] = useState({});

  // Save to Drive state
  const { googleToken } = useAuth();
  const [folderPickerOpen, setFolderPickerOpen] = useState(false);
  const [selectedExperiment, setSelectedExperiment] = useState(null);
  const [savingToDrive, setSavingToDrive] = useState(false);

  // Real experiments data from Supabase
  const [experiments, setExperiments] = useState([]);
  const [loadingExperiments, setLoadingExperiments] = useState(true);

  // Fetch experiments from Supabase
  useEffect(() => {
    const fetchExperiments = async () => {
      try {
        setLoadingExperiments(true);
        const { data, error } = await supabase
          .from('experiments')
          .select('*')
          .order('date', { ascending: false });
        if (error) throw error;
        setExperiments(data || []);
      } catch (error) {
        console.error('Error fetching experiments:', error);
      } finally {
        setLoadingExperiments(false);
      }
    };
    fetchExperiments();
  }, []);

  const updateRecentCalculator = useCallback((id) => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem('benchmind_recent');
      const current = raw ? JSON.parse(raw) : [];
      const filtered = Array.isArray(current) ? current.filter((item) => item !== id) : [];
      window.localStorage.setItem('benchmind_recent', JSON.stringify([id, ...filtered].slice(0, 3)));
    } catch { }
  }, []);

  const launchCalculator = useCallback((id) => {
    updateRecentCalculator(id);
    setRequestedCalculatorId(id);
    setActiveSection('calculators');
  }, [updateRecentCalculator]);

  const consumeRequestedCalculator = useCallback(() => {
    setRequestedCalculatorId(null);
  }, []);

  // Save to Drive handler
  const handleSaveToDrive = async (folder) => {
    if (!selectedExperiment) return;
    setSavingToDrive(true);
    try {
      // Create new spreadsheet in selected folder
      const spreadsheet = await createSpreadsheet(
        googleToken,
        selectedExperiment.name,
        folder.id
      );
      // Write experiment data to the spreadsheet
      await writeSheetData(
        googleToken,
        spreadsheet.spreadsheetId,
        [
          ['Field', 'Value'],
          ['Experiment Name', selectedExperiment.name],
          ['Date', selectedExperiment.date],
          ['Status', selectedExperiment.status],
          ['Type', selectedExperiment.type],
          ['Hypothesis', selectedExperiment.hypothesis],
          ['Notes', selectedExperiment.notes],
        ]
      );
      // Brief success message
      alert('Saved to Drive! 🎉');
      setFolderPickerOpen(false);
      setSelectedExperiment(null);
    } catch (error) {
      console.error('Failed to save to Drive:', error);
      alert('Error saving to Drive. Please try again.');
    } finally {
      setSavingToDrive(false);
    }
  };

  function addSplitPanel() {
    if (splitPanels.length >= 3) return;
    const id = `panel-${Date.now()}`;
    setSplitPanels(current => {
      const next = [...current, id];
      const equalPct = 100 / next.length;
      const newHeights = {};
      next.forEach(pid => { newHeights[pid] = equalPct; });
      setPanelHeights(newHeights);
      return next;
    });
    setIsSplitOpen(true);
  }

  function removeSplitPanel(id) {
    setSplitPanels(current => {
      const next = current.filter(p => p !== id);
      if (next.length === 0) {
        setIsSplitOpen(false);
      } else {
        const equalPct = 100 / next.length;
        const newHeights = {};
        next.forEach(pid => { newHeights[pid] = equalPct; });
        setPanelHeights(newHeights);
      }
      return next;
    });
  }

  function closeAllPanels() {
    setSplitPanels([]);
    setIsSplitOpen(false);
  }

  function startResize(e) {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = splitWidth;
    const totalWidth = document.body.clientWidth;
    function onMouseMove(e) {
      const delta = startX - e.clientX;
      const newSplitPercent = Math.min(70, Math.max(25, startWidth + (delta / totalWidth) * 100));
      setSplitWidth(newSplitPercent);
    }
    function onMouseUp() {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    }
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  }

  function startVerticalResize(e, topPanelId, bottomPanelId) {
    e.preventDefault();
    const container = e.currentTarget.parentElement;
    const containerHeight = container.getBoundingClientRect().height;
    const startY = e.clientY;
    const startTopPct = panelHeights[topPanelId] ?? (100 / splitPanels.length);
    const startBottomPct = panelHeights[bottomPanelId] ?? (100 / splitPanels.length);

    function onMouseMove(e) {
      const delta = e.clientY - startY;
      const deltaPct = (delta / containerHeight) * 100;
      const newTop = Math.min(80, Math.max(10, startTopPct + deltaPct));
      const newBottom = Math.min(80, Math.max(10, startBottomPct - deltaPct));
      setPanelHeights(prev => ({
        ...prev,
        [topPanelId]: newTop,
        [bottomPanelId]: newBottom,
      }));
    }

    function onMouseUp() {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    }

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  }

  // Helper function to render experiments section (only in Home view)
  const renderExperimentsSection = () => {
    if (activeSection !== 'home') return null;
    if (loadingExperiments) {
      return (
        <div className="mt-8 px-6 pb-8">
          <h2 className="text-xl font-bold text-gray-800 mb-4">🧪 Your Experiments</h2>
          <div className="flex justify-center items-center py-12">
            <div className="text-gray-500">Loading experiments...</div>
          </div>
        </div>
      );
    }
    if (experiments.length === 0) {
      return (
        <div className="mt-8 px-6 pb-8">
          <h2 className="text-xl font-bold text-gray-800 mb-4">🧪 Your Experiments</h2>
          <div className="bg-white rounded-lg shadow-md border border-gray-200 p-8 text-center">
            <p className="text-gray-500">No experiments found. Create your first experiment to get started.</p>
          </div>
        </div>
      );
    }
    return (
      <div className="mt-8 px-6 pb-8">
        <h2 className="text-xl font-bold text-gray-800 mb-4">🧪 Your Experiments</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {experiments.map((exp) => (
            <div key={exp.id} className="bg-white rounded-lg shadow-md border border-gray-200 overflow-hidden hover:shadow-lg transition">
              <div className="p-4 border-b border-gray-100 bg-gray-50">
                <h3 className="font-semibold text-gray-800 text-lg">{exp.name}</h3>
                <p className="text-xs text-gray-500 mt-1">{exp.date} · {exp.type}</p>
              </div>
              <div className="p-4 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-sm font-medium text-gray-600">Status:</span>
                  <span className={`text-xs px-2 py-1 rounded-full ${exp.status === 'Completed' ? 'bg-green-100 text-green-800' : exp.status === 'In Progress' ? 'bg-yellow-100 text-yellow-800' : 'bg-gray-100 text-gray-800'}`}>
                    {exp.status}
                  </span>
                </div>
                <div>
                  <p className="text-sm text-gray-600 font-medium">Hypothesis:</p>
                  <p className="text-sm text-gray-700 mt-0.5 line-clamp-2">{exp.hypothesis}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600 font-medium">Notes:</p>
                  <p className="text-sm text-gray-700 mt-0.5 line-clamp-2">{exp.notes}</p>
                </div>
              </div>
              <div className="px-4 pb-4 pt-1">
                {googleToken && (
                  <button
                    onClick={() => {
                      setSelectedExperiment(exp);
                      setFolderPickerOpen(true);
                    }}
                    disabled={savingToDrive}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white text-sm font-medium rounded-md transition disabled:opacity-50"
                  >
                    📊 Save to Drive
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        {!googleToken && (
          <div className="mt-6 p-4 bg-yellow-50 border border-yellow-200 rounded-lg text-yellow-800 text-sm">
            🔐 Connect Google Drive to enable "Save to Drive" for experiments.
          </div>
        )}
      </div>
    );
  };

  const mainContent = (
    <DashboardShell
      activeSection={activeSection}
      onSectionChange={setActiveSection}
      onSplitOpen={addSplitPanel}
      isSplitOpen={isSplitOpen}
    >
      {activeSection === 'home' ? (
        <>
          <HomePage onLaunchCalculator={launchCalculator} />
          {renderExperimentsSection()}
        </>
      ) : activeSection === 'calculators' ? (
        <CalculatorWorkspace
          initialCalculatorId={requestedCalculatorId}
          onOpenCalculator={updateRecentCalculator}
          onInitialCalculatorConsumed={consumeRequestedCalculator}
        />
      ) : activeSection === 'lab' ? (
        <LabPage />
      ) : activeSection === 'planner' ? (
        <WeeklyPlanner />
      ) : activeSection === 'timers' ? (
        <LabTimers
          timers={timers}
          customTimer={customTimer}
          customName={customName}
          customMinutes={customMinutes}
          onToggle={onToggle}
          onReset={onReset}
          onUpdateCustom={onUpdateCustom}
        />
      ) : activeSection === 'cultures' ? (
        <CulturesTracker />
      ) : activeSection === 'progress' ? (
        <ProgressTracker />
      ) : activeSection === 'vector-design' ? (
        <VectorDesignTracker />
      ) : activeSection === 'research' ? (
        <ResearchPage />
      ) : (
        <VirusStockRegistry />
      )}
    </DashboardShell>
  );

  const splitViewContent = (
    <div style={{ display: 'flex', width: '100%', height: '100vh', overflow: 'hidden', alignItems: 'stretch' }}>
      <div style={{ flex: `0 0 ${100 - splitWidth}%`, minWidth: 0, overflow: 'auto', height: '100%' }}>
        {mainContent}
      </div>

      <div
        onMouseDown={startResize}
        style={{ width: '5px', cursor: 'col-resize', background: 'var(--color-border)', flexShrink: 0, alignSelf: 'stretch' }}
        onMouseEnter={e => e.currentTarget.style.background = 'var(--color-primary)'}
        onMouseLeave={e => e.currentTarget.style.background = 'var(--color-border)'}
      />

      <div style={{ flex: `0 0 ${splitWidth}%`, minWidth: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden', minHeight: '100vh' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 12px', borderBottom: '1px solid var(--color-border)', background: 'var(--color-surface)', flexShrink: 0 }}>
          <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--color-text-muted)' }}>SPLIT VIEW</span>
          <div style={{ display: 'flex', gap: '8px' }}>
            {splitPanels.length < 3 && (
              <button type="button" onClick={addSplitPanel} style={{ fontSize: '0.8rem', padding: '3px 10px', borderRadius: '4px', border: '1px solid var(--color-border)', background: 'var(--color-surface)', color: 'var(--color-primary)', cursor: 'pointer', fontWeight: 600 }}>
                + Add Panel
              </button>
            )}
            <button type="button" onClick={closeAllPanels} style={{ fontSize: '0.8rem', padding: '3px 10px', borderRadius: '4px', border: 'none', background: 'none', color: 'var(--color-text-muted)', cursor: 'pointer' }}>
              Close All
            </button>
          </div>
        </div>

        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minHeight: 0 }}>
          {splitPanels.map((id, index) => (
            <React.Fragment key={id}>
              {index > 0 && (
                <div
                  onMouseDown={e => startVerticalResize(e, splitPanels[index - 1], id)}
                  style={{ height: '6px', cursor: 'row-resize', background: 'var(--color-border)', flexShrink: 0, zIndex: 10 }}
                  onMouseEnter={e => e.currentTarget.style.background = 'var(--color-primary)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'var(--color-border)'}
                />
              )}
              <div style={{ flex: panelHeights[id] ? `0 0 calc(${panelHeights[id]}% - 6px)` : 1, overflow: 'hidden', minHeight: 0 }}>
                <SplitPanel
                  panelId={id}
                  onClose={() => removeSplitPanel(id)}
                  timers={timers}
                  customTimer={customTimer}
                  customName={customName}
                  customMinutes={customMinutes}
                  onToggle={onToggle}
                  onReset={onReset}
                  onUpdateCustom={onUpdateCustom}
                />
              </div>
            </React.Fragment>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {!isSplitOpen ? mainContent : splitViewContent}
      <DriveFolderPicker
        isOpen={folderPickerOpen}
        onClose={() => {
          setFolderPickerOpen(false);
          setSelectedExperiment(null);
        }}
        onSelect={handleSaveToDrive}
      />
    </>
  );
}
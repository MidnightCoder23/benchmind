import { useState } from 'react';
import ExperimentNotebook from './ExperimentNotebook';
import StickyNotes from './StickyNotes';
import WeeklyPlanner from './WeeklyPlanner';
import Protocols from './Protocols';

const sections = [
  { id: 'experiments', label: 'Experiments' },
  { id: 'protocols', label: 'Protocols' },
  { id: 'planner', label: 'Weekly Planner' },
  { id: 'notes', label: 'Sticky Notes' },
];

export default function LabPage() {
  const [activeSection, setActiveSection] = useState('experiments');

  return (
    <section className="lab-page" aria-label="Lab tools">
      <div className="workspace-intro">
        <h2>Lab</h2>
        <p>Keep experiments, planning, and short-form notes together in one bench-friendly space.</p>
      </div>

      <div className="lab-subnav" role="tablist" aria-label="Lab sections">
        {sections.map((section) => (
          <button
            key={section.id}
            type="button"
            className={activeSection === section.id ? 'section-nav-button section-nav-button-active' : 'section-nav-button'}
            onClick={() => setActiveSection(section.id)}
          >
            {section.label}
          </button>
        ))}
      </div>

      {activeSection === 'experiments' ? (
        <ExperimentNotebook />
      ) : activeSection === 'planner' ? (
        <WeeklyPlanner />
      ) : activeSection === 'protocols' ? (
        <Protocols />
      ) : (
        <StickyNotes />
      )}
    </section>
  );
}

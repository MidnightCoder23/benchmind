import { useEffect, useMemo, useState } from 'react';
import { getCalculatorById } from './calculatorCatalog';

const categorySections = [
  {
    title: 'Cell Culture',
    ids: ['seeding', 'viability', 'resuspension', 'moi'],
  },
  {
    title: 'Molecular',
    ids: ['dilution', 'molarity', 'fold-dilution', 'master-mix', 'tm', 'percent-solution'],
  },
  {
    title: 'Protein',
    ids: ['bradford-bca', 'wb-loading'],
  },
  {
    title: 'Viral & Dosing',
    ids: ['dosing-v2', 'moi'],
  },
  {
    title: 'Organoid',
    ids: ['matrigel-dome', 'growth-factors'],
  },
];

export default function CalculatorWorkspace({
  initialCalculatorId = null,
  onOpenCalculator = () => {},
  onInitialCalculatorConsumed = () => {},
}) {
  const [activeCalculatorId, setActiveCalculatorId] = useState(null);

  useEffect(() => {
    if (initialCalculatorId) {
      setActiveCalculatorId(initialCalculatorId);
      onInitialCalculatorConsumed();
    }
  }, [initialCalculatorId, onInitialCalculatorConsumed]);

  const activeCalculator = useMemo(
    () => getCalculatorById(activeCalculatorId),
    [activeCalculatorId],
  );

  if (activeCalculator) {
    const ActiveComponent = activeCalculator.component;

    return (
      <section className="calculator-view" aria-label={`${activeCalculator.name} calculator`}>
        <button
          type="button"
          className="back-button"
          onClick={() => setActiveCalculatorId(null)}
        >
          <span aria-hidden="true">←</span>
          Back
        </button>

        <div className="calculator-view-header">
          <div className="calculator-title-row">
            <span className="calculator-emoji" aria-hidden="true">
              {activeCalculator.icon}
            </span>
            <div>
              <h2>{activeCalculator.name} Calculator</h2>
              <p>{activeCalculator.description}</p>
            </div>
          </div>
        </div>

        <div className="calculator-stage">
          <ActiveComponent />
        </div>
      </section>
    );
  }

  return (
    <section className="workspace-home" aria-label="Calculator dashboard">
      <div className="workspace-intro">
        <h2>Calculator Dashboard</h2>
        <p>
          Pick a workflow to open it full screen. Each calculator stays focused
          and easy to return from.
        </p>
      </div>

      <div className="calculator-categories">
        {categorySections.map((section) => (
          <section key={section.title} className="calculator-category">
            <h3 className="calculator-category-title">{section.title}</h3>
            <div className="launcher-grid calculator-category-grid">
              {section.ids.map((id) => {
                const calculator = getCalculatorById(id);
                if (!calculator) {
                  return null;
                }

                return (
                  <button
                    key={`${section.title}-${calculator.id}`}
                    type="button"
                    className="launcher-card calculator-launcher-card"
                    onClick={() => {
                      setActiveCalculatorId(calculator.id);
                      onOpenCalculator(calculator.id);
                    }}
                  >
                    <span className="launcher-icon" aria-hidden="true">
                      {calculator.icon}
                    </span>
                    <span className="launcher-name">{calculator.name}</span>
                    <span className="launcher-description">{calculator.description}</span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </section>
  );
}

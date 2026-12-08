import React from 'react';
import { buildSummary, type SummaryInput } from '../lib/summary';

// Keep a sign glued to its amount so "+£454.55" never breaks across lines.
const glue = (t: string) => t.replace(/([+\-−])(£)/g, '$1\u2060$2');

export const NarrativeSummary: React.FC<{ input: SummaryInput }> = ({ input }) => {
  const [lead, ...rest] = buildSummary(input);
  return (
    <section className="narrative-box" aria-label="Summary of your selection">
      <h2 className="narrative-title">Your selection in words</h2>
      <p className="narrative-lead">{glue(lead)}</p>
      {rest.map((line, idx) => (
        <p key={idx} className="narrative-line">
          {glue(line)}
        </p>
      ))}
    </section>
  );
};

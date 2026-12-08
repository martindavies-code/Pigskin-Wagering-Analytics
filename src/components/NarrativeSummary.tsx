import React from 'react';
import { buildSummary, type SummaryInput } from '../lib/summary';

export const NarrativeSummary: React.FC<{ input: SummaryInput }> = ({ input }) => {
  const [lead, ...rest] = buildSummary(input);
  return (
    <section className="narrative-box" aria-label="Summary of your selection">
      <h2 className="narrative-title">Your selection in words</h2>
      <p className="narrative-lead">{lead}</p>
      {rest.map((line, idx) => (
        <p key={idx} className="narrative-line">
          {line}
        </p>
      ))}
    </section>
  );
};

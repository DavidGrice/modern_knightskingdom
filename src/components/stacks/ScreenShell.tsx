'use client';
// The head and the foot of the two screens that are not made of the kit yet: the knight's making and the Chronicle of Deeds.
export function ScreenHead({ title, hint }: { title: React.ReactNode; hint: React.ReactNode }) {
  return (
    <div className="kk-screen-head">
      <h2>{title}</h2>
      <span className="rule" />
      <span className="hint">{hint}</span>
    </div>
  );
}

export function ScreenActions({ children }: { children: React.ReactNode }) {
  return <div className="kk-screen-actions">{children}</div>;
}

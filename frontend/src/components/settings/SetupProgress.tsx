export function SetupProgress({ step }: { step: 1 | 2 | 3 }) {
  const labels = ['Your name', 'Categories', 'Bank accounts'];
  return (
    <div className="setup-progress" aria-label={`Step ${step} of 3, ${labels[step - 1]}`}>
      <div><span>{labels[step - 1]}</span><span>Step {step} of 3</span></div>
      <div className="setup-progress-track" aria-hidden="true">
        {labels.map((label, index) => <span key={label} className={index < step ? 'active' : ''} />)}
      </div>
    </div>
  );
}

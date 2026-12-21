import type { ReactNode } from "react";

interface FieldProps {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}

export function Field({ label, hint, error, children }: FieldProps) {
  return (
    <div className={`form-field${error ? " has-error" : ""}`}>
      <div className="form-label-row">
        <span className="form-label">{label}</span>
        {hint && <span className="form-hint">{hint}</span>}
      </div>
      <div className="form-control">{children}</div>
      {error && <div className="field-error">{error}</div>}
    </div>
  );
}

interface FormSectionProps {
  title: string;
  description?: string;
  children: ReactNode;
}

export function FormSection({ title, description, children }: FormSectionProps) {
  return (
    <section className="form-section">
      <div className="form-section-head">
        <h3>{title}</h3>
        {description && <p>{description}</p>}
      </div>
      <div className="form-grid">{children}</div>
    </section>
  );
}

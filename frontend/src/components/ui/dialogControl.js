// src/components/ui/dialogControl.js
// Props for a control inside a DialogField, so it is styled and described consistently.
export const controlProps = (id, error) => ({
  id,
  className: `import-dialog__control${error ? ' import-dialog__control--invalid' : ''}`,
  'aria-invalid': !!error,
  'aria-describedby': error ? `${id}-err` : undefined,
});

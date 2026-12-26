// True when a mouse press landed on the dimmed page around a dialog: not on the dialog
// itself, and not on the backdrop's own scrollbar (which shows when the dialog is tall).
export function isBackdropPress(e) {
  const backdrop = e.currentTarget;
  if (e.target !== backdrop) return false;
  return !(backdrop.scrollHeight > backdrop.clientHeight && e.clientX >= backdrop.clientWidth);
}

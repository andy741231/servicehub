import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AccessibleModal, useConfirm } from './Dialog.jsx';

afterEach(cleanup);
const names = () => screen.queryAllByRole('dialog').map((el) => el.getAttribute('aria-label') || el.querySelector('h3').textContent);

/** A list in a window, with a question asked from it, like the editor's saved sections. */
function List({ onClose, answer }) {
  const { confirmDialog, ConfirmDialogMount } = useConfirm();
  return (
    <>
      <AccessibleModal label="List" onClose={onClose}>
        <button type="button" onClick={async () => answer(await confirmDialog({ title: 'Delete it?' }))}>Delete</button>
      </AccessibleModal>
      {ConfirmDialogMount}
    </>
  );
}

describe('Esc', () => {
  it('closes the window on top only, and the page behind never gets the key', async () => {
    const [close, answer, page] = [vi.fn(), vi.fn(), vi.fn()];
    const esc = () => fireEvent.keyDown(document.activeElement, { key: 'Escape' });
    const view = render(<List onClose={close} answer={answer} />);
    document.addEventListener('keydown', page); // listens after the windows do
    try {
      fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
      expect(names()).toEqual(['List', 'Delete it?']);
      // Typing or a new render of the list behind doesn't change which one is on top.
      view.rerender(<List onClose={close} answer={answer} />);
      esc();
      await vi.waitFor(() => expect(answer).toHaveBeenCalledWith(false));
      expect(names()).toEqual(['List']);
      expect(close).not.toHaveBeenCalled();
      esc();
      expect(close).toHaveBeenCalledTimes(1);
      expect(page).not.toHaveBeenCalled();
      view.unmount();
      esc();
      expect(page).toHaveBeenCalledTimes(1);
    } finally { document.removeEventListener('keydown', page); }
  });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Input } from '../src/components/ui/Input';
import { Modal } from '../src/components/ui/Modal';
import { StudioShell } from '../src/components/layout/StudioShell';
import { validateStepBuffer, MAX_STEP_FILE_BYTES } from '../src/utils/validation';
import { stepFileCache } from '../src/services/stepFileCache';
import { useProjectsStore } from '../src/store/useProjectsStore';
import { useAuthStore } from '../src/store/useAuthStore';

describe('STEP buffer validation', () => {
  it('accepts valid ISO-10303-21 STEP buffer within size limit', () => {
    const encoder = new TextEncoder();
    const buf = encoder.encode('ISO-10303-21;\nHEADER;\nENDSEC;\n').buffer;
    expect(validateStepBuffer(buf)).toEqual({ valid: true });
  });

  it('rejects empty buffer', () => {
    const buf = new ArrayBuffer(0);
    expect(validateStepBuffer(buf).valid).toBe(false);
  });

  it('rejects buffer exceeding MAX_STEP_FILE_BYTES', () => {
    const fakeLarge = { byteLength: MAX_STEP_FILE_BYTES + 1 } as ArrayBuffer;
    expect(validateStepBuffer(fakeLarge).valid).toBe(false);
  });

  it('rejects buffer missing ISO-10303-21; magic header', () => {
    const encoder = new TextEncoder();
    const buf = encoder.encode('NOT-A-STEP-FILE').buffer;
    expect(validateStepBuffer(buf).valid).toBe(false);
  });
});

describe('Input accessibility', () => {
  it('generates unique IDs and links error via aria-describedby', () => {
    render(
      <>
        <Input label="Project Name" error="Required field" />
        <Input label="Project Name" hint="Optional hint" />
      </>,
    );

    const [firstInput, secondInput] = screen.getAllByLabelText('Project Name');
    expect(firstInput).toBeDefined();
    expect(secondInput).toBeDefined();
    expect(firstInput!.id).not.toBe(secondInput!.id);

    const errDescId = firstInput!.getAttribute('aria-describedby');
    expect(errDescId).toBeTruthy();
    expect(document.getElementById(errDescId!)?.textContent).toBe('Required field');

    const hintDescId = secondInput!.getAttribute('aria-describedby');
    expect(hintDescId).toBeTruthy();
    expect(document.getElementById(hintDescId!)?.textContent).toBe('Optional hint');
  });
});

describe('Modal focus trapping', () => {
  it('wraps Tab and Shift+Tab within modal panel', () => {
    const onClose = vi.fn();
    render(
      <Modal
        open={true}
        onClose={onClose}
        title="Test Modal"
        footer={<button type="button">Confirm</button>}
      >
        <input aria-label="Inside input" />
      </Modal>,
    );

    const closeBtn = screen.getByRole('button', { name: 'Close dialog' });
    const confirmBtn = screen.getByRole('button', { name: 'Confirm' });

    confirmBtn.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(closeBtn);

    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(confirmBtn);
  });
});

describe('StudioShell drawer accessibility', () => {
  it('renders dialog attributes and closes on Escape', () => {
    render(
      <StudioShell
        leftPanel={<div>Left Content</div>}
        viewport={<div>Viewport</div>}
        rightPanel={<div>Right Content</div>}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Import & Projects/i }));
    const leftDialog = screen.getByRole('dialog', { name: 'Import and Projects' });
    expect(leftDialog.getAttribute('aria-modal')).toBe('true');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Import and Projects' })).toBeNull();
  });
});

describe('Auth signOut session cleanup', () => {
  beforeEach(() => {
    stepFileCache.clear();
  });

  it('clears stepFileCache and resets projects store on signOut', async () => {
    stepFileCache.set('k1', {
      filename: 'part.step',
      sizeBytes: 16,
      buffer: new ArrayBuffer(16),
    });
    useProjectsStore.setState({ total: 3, error: 'old error' });

    await useAuthStore.getState().signOut();

    expect(stepFileCache.get('k1')).toBeUndefined();
    expect(useProjectsStore.getState().total).toBe(0);
    expect(useProjectsStore.getState().error).toBeNull();
  });
});

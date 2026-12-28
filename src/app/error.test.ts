// @vitest-environment happy-dom
// What stands on the page when the whole app has failed, whatever style it wore: that the journey is safe, and a way back.
import '@/testing/page';
import { fireEvent, render, screen } from '@testing-library/react';
import { createElement as h } from 'react';
import { expect, it, vi } from 'vitest';
import { errorLog } from '@/lib/errorLog';
import AppError from './error';

it('an app that failed says so, writes down why, and begins afresh at a press', () => {
  const reload = vi.spyOn(window.location, 'reload').mockImplementation(() => {});
  const error = new Error('the bridge is out');
  const { rerender } = render(h(AppError, { error, reset: () => {} }));
  rerender(h(AppError, { error, reset: () => {} }));
  expect(errorLog.map(({ kind, message, count }) => [kind, message, count])).toEqual([['app', 'Error: the bridge is out', 1]]);
  expect(screen.getByRole('alert').textContent).toMatch(/^Something broke.*Your saved journey is safe\.Reload$/);
  expect(screen.getByRole('heading').textContent).toBe('Something broke');
  expect(reload).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
  expect(reload).toHaveBeenCalledTimes(1);
});

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { RequireAuth } from '../../app/guards';
import { authApi } from '../api/authApi';
import { ApiError } from '../api/errors';
import type { AuthMeUser } from '../api/types';
import { AuthProvider } from './AuthContext';
import { tokenStore } from './tokenStore';

const user = { id: '1', role: 'STUDENT', email: 'a@ku.edu.np' } as AuthMeUser;

function renderApp() {
  tokenStore.setTokens('access', 'refresh');
  render(
    <MemoryRouter initialEntries={['/app']}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element="login page" />
          <Route element={<RequireAuth />}>
            <Route path="/app" element="private page" />
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('restoring a session', () => {
  it('keeps the user signed in through an outage and recovers on retry', async () => {
    vi.spyOn(authApi, 'me').mockRejectedValueOnce(new ApiError('down', 503)).mockResolvedValue(user);
    renderApp();
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('private page')).toBeInTheDocument();
    expect(tokenStore.hasSession()).toBe(true);
  });

  it('signs out when the server rejects the session', async () => {
    vi.spyOn(authApi, 'me').mockRejectedValue(new ApiError('no', 401));
    renderApp();
    expect(await screen.findByText('login page')).toBeInTheDocument();
    expect(tokenStore.hasSession()).toBe(false);
  });
});
